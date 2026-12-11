import { createHmac } from "node:crypto";
import { reviewSecret } from "./secret.ts";

type Env = Record<string, string | undefined>;

// [limit, windowSec].
export const DEFAULT_LIMITS = {
  create: [10, 600], // per IP
  lookupMiss: [30, 60], // per IP; only requests that end in "room not found"
  guestRead: [900, 60], // per IP + room, unauthenticated reads of a live room
  seat: [12, 60], // per device token
  seatRoom: [120, 60], // per room
  authRead: [240, 60], // per token + room
  hostMutation: [120, 60], // per host token + room
  recovery: [5, 900], // per room + IP: recoverHost / claimHostTransfer, failed or not
  recoveryRoom: [20, 900], // per room, against attackers spread over many IPs
  recoveryIp: [30, 900], // per IP, against one source sweeping many rooms
} as const satisfies Record<string, readonly [number, number]>;
export type Bucket = keyof typeof DEFAULT_LIMITS;
// Mirrors the Worker's `limit <= 10000` validation in /api/limits; a larger value would be rejected (400).
export const MAX_LIMIT = 10_000;

export interface LimitAdapter {
  hit(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; retryAfter: number }>;
}
export type LimitResult = { ok: true } | { ok: false; retryAfter: number; unavailable?: boolean };

// Non-production defaults are x100 so the test suites never trip them; WEREWOLF_RATE_LIMITS overrides exactly.
export function limitFor(bucket: Bucket, env: Env = process.env): readonly [number, number] {
  try {
    const override = JSON.parse(env.WEREWOLF_RATE_LIMITS ?? "null")?.[bucket];
    if (Array.isArray(override) && override.every((n) => Number.isInteger(n) && n >= 1) && override.length === 2) return [Math.min(override[0], MAX_LIMIT), override[1]];
  } catch {}
  const [limit, windowSec] = DEFAULT_LIMITS[bucket];
  return [Math.min(env.NODE_ENV === "production" ? limit : limit * 100, MAX_LIMIT), windowSec];
}

// Hashed so neither raw IPs nor tokens ever leave this process.
export function limiterKey(bucket: Bucket, parts: string[], secret: string) {
  const key = createHmac("sha256", secret).update("werewolf-limit-v1").digest();
  return createHmac("sha256", key).update(`${bucket}|${parts.join("|")}`).digest("hex");
}

// Never trust a client-supplied X-Forwarded-For.
export function clientIp(headers: Headers, env: Env = process.env) {
  if (env.VERCEL === "1") return headers.get("x-real-ip") ?? "unknown";
  const trusted = env.WEREWOLF_TRUSTED_IP_HEADER;
  return (trusted && headers.get(trusted)) || "local";
}

// shortcut: per-process map, dev/test only (production uses the Cloudflare adapter).
export function memoryAdapter(): LimitAdapter {
  const global = globalThis as typeof globalThis & { __masoiLimits?: Map<string, { count: number; resetAt: number }> };
  const windows = (global.__masoiLimits ??= new Map());
  return {
    async hit(key, limit, windowSec) {
      const now = Date.now();
      for (const [id, entry] of windows) if (entry.resetAt <= now) windows.delete(id);
      const entry = windows.get(key) ?? { count: 0, resetAt: now + windowSec * 1000 };
      windows.set(key, entry);
      entry.count++;
      return { ok: entry.count <= limit, retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
    },
  };
}

export function durableAdapter(base: string, secret: string, timeoutMs = 2_000): LimitAdapter {
  const url = new URL("/api/limits?managed=1", base);
  url.protocol = url.protocol === "wss:" || url.protocol === "https:" ? "https:" : "http:";
  return {
    async hit(key, limit, windowSec) {
      const response = await fetch(url, {
        method: "POST", cache: "no-store", signal: AbortSignal.timeout(timeoutMs),
        headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
        body: JSON.stringify({ key, limit, windowSec }),
      });
      const data = await response.json() as { ok?: boolean; retryAfter?: number };
      if (!response.ok || typeof data.ok !== "boolean") throw new Error(`Limiter responded ${response.status}`);
      return { ok: data.ok, retryAfter: Math.max(1, Math.ceil(Number(data.retryAfter) || 1)) };
    },
  };
}

function defaultAdapter(env: Env): LimitAdapter | undefined {
  // WEREWOLF_LIMITER_TIMEOUT_MS is for local wrangler only: creating a Durable Object takes 0.5-2.5 s on a Windows workerd.
  const timeout = Number(env.WEREWOLF_LIMITER_TIMEOUT_MS);
  if (env.WEREWOLF_V2_SECRET && env.NEXT_PUBLIC_WS_URL) {
    return durableAdapter(env.NEXT_PUBLIC_WS_URL, env.WEREWOLF_V2_SECRET, timeout >= 500 && timeout <= 30_000 ? timeout : undefined);
  }
  return env.NODE_ENV === "production" ? undefined : memoryAdapter();
}

/**
 * Failure policy: if the limiter errors or is unavailable, "create" and the recovery buckets fail closed
 * (unavailable: true, callers answer 503) and every other bucket fails open with a redacted warning.
 */
const FAIL_CLOSED: readonly Bucket[] = ["create", "recovery", "recoveryRoom", "recoveryIp"];
export async function checkLimit(
  bucket: Bucket, parts: string[], options: { adapter?: LimitAdapter; env?: Env } = {},
): Promise<LimitResult> {
  const env = options.env ?? process.env;
  try {
    const adapter = options.adapter ?? defaultAdapter(env);
    if (!adapter) throw new Error("no backend");
    const [limit, windowSec] = limitFor(bucket, env);
    const result = await adapter.hit(limiterKey(bucket, parts, reviewSecret(env)), limit, windowSec);
    return result.ok ? { ok: true } : { ok: false, retryAfter: result.retryAfter };
  } catch (error) {
    console.warn("rate limiter unavailable", { bucket, reason: error instanceof Error ? error.message : "error" });
    return FAIL_CLOSED.includes(bucket) ? { ok: false, retryAfter: 0, unavailable: true } : { ok: true };
  }
}
