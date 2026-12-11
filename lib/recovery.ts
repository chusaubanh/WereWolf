import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

type Env = Record<string, string | undefined>;
export type Purpose = "recovery" | "transfer";
export interface RecoveryVerifier { v: number; verifier: string }

const DEV_KEY = "werewolf-dev-recovery-key-not-for-production";
const MIN_KEY = 32;
const TRANSFER_TTL_MS = 5 * 60_000;
// Outside production a test may shorten the transfer lifetime to exercise expiry.
export const transferTtl = (env: Env = process.env) =>
  env.NODE_ENV !== "production" && Number(env.WEREWOLF_TRANSFER_TTL_MS) > 0 ? Number(env.WEREWOLF_TRANSFER_TTL_MS) : TRANSFER_TTL_MS;
export const newInstanceId = () => randomBytes(16).toString("base64url");

/**
 * Current key first, then the previous one (version - 1) so verifiers made before a rotation still verify.
 * null = not configured: production without a valid key fails closed, never a random fallback.
 * Rotation: set WEREWOLF_RECOVERY_KEY_PREVIOUS to the old key, WEREWOLF_RECOVERY_KEY to a new one and bump
 * WEREWOLF_RECOVERY_KEY_VERSION; a code verifies under the old key until its owner rotates it again.
 */
export function recoveryKeys(env: Env = process.env) {
  const version = Number(env.WEREWOLF_RECOVERY_KEY_VERSION ?? 1);
  if (!Number.isInteger(version) || version < 1) return null;
  const configured = env.WEREWOLF_RECOVERY_KEY;
  const key = configured ?? (env.NODE_ENV === "production" ? undefined : DEV_KEY);
  if (!key || key.length < MIN_KEY) return null;
  const keys = [{ v: version, key }];
  const previous = env.WEREWOLF_RECOVERY_KEY_PREVIOUS;
  if (previous && previous.length >= MIN_KEY && version > 1) keys.push({ v: version - 1, key: previous });
  return keys;
}

const digest = (key: string, purpose: Purpose, instanceId: string, code: string) =>
  createHmac("sha256", key).update(`werewolf-host-cred-v1|${purpose}|${instanceId}|${code}`).digest("hex");

export function makeVerifier(purpose: Purpose, instanceId: string, code: string, env: Env = process.env): RecoveryVerifier | null {
  const current = recoveryKeys(env)?.[0];
  return current ? { v: current.v, verifier: digest(current.key, purpose, instanceId, code) } : null;
}

// Always does the HMAC work, whether or not something is stored, so a miss costs the same as a near miss.
export function matchesVerifier(
  stored: { verifier: string; v?: number } | undefined, purpose: Purpose, instanceId: string | undefined, code: string, env: Env = process.env,
) {
  let ok = false;
  for (const { v, key } of recoveryKeys(env) ?? []) {
    const expected = Buffer.from(digest(key, purpose, instanceId ?? "", code));
    const actual = Buffer.from(stored?.verifier ?? "");
    if (stored && instanceId && (stored.v === undefined || stored.v === v) && actual.length === expected.length && timingSafeEqual(actual, expected)) ok = true;
  }
  return ok;
}
