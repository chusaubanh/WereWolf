// Server-side structured log lines (SPEC-11 §7). Pure and allowlisted: nothing from a request (room code, name,
// token, recovery code, IP, URL) can reach a line, because only enumerated values or bounded numbers are copied.
import type { Bucket } from "./rate-limit.ts";

const ACTIONS = new Set([
  "create", "seat", "leave", "recoverHost", "claimHostTransfer", "rotateRecovery", "createHostTransfer", "cancelHostTransfer",
  "config", "kick", "updateDeck", "reviewDeck", "deal", "rematch", "reset", "saveGame", "manualConsole", "manualRecordAction",
  "manualPreviewNight", "manualPublishNight", "manualSaveDay", "manualPreviewDay", "manualPublishDay", "manualPreviewHunter",
  "manualResolveHunter", "manualPublishFinish", "manualStartNight", "manualPreviewOverride", "manualOverride", "guidedAnswer", "guidedNext",
]);
const BUCKETS = new Set<string>(["create", "lookupMiss", "guestRead", "seat", "seatRoom", "authRead", "hostMutation", "recovery", "recoveryRoom", "recoveryIp"]);
const OUTCOMES = ["ok", "idempotent", "denied", "limited", "unavailable"] as const;
export type RecoveryOutcome = typeof OUTCOMES[number];
const int = (n: number, max: number) => Number.isFinite(n) ? Math.max(0, Math.min(max, Math.round(n))) : 0;

export function roomApiLine(input: { method: string; action?: unknown; status: number; ms: number; cas: number; limited?: Bucket }) {
  return JSON.stringify({
    evt: "room_api",
    method: input.method === "POST" ? "POST" : "GET",
    action: typeof input.action === "string" && ACTIONS.has(input.action) ? input.action : input.method === "POST" ? "other" : "read",
    status: int(input.status, 599),
    ms: int(input.ms, 600_000),
    cas: int(input.cas, 100),
    limited: input.limited && BUCKETS.has(input.limited) ? input.limited : undefined,
  });
}

export function recoveryOutcome(status: number, idempotent: boolean): RecoveryOutcome {
  if (status === 200) return idempotent ? "idempotent" : "ok";
  if (status === 429) return "limited";
  return status === 503 ? "unavailable" : "denied";
}

export function recoveryLine(action: unknown, status: number, idempotent: boolean) {
  return JSON.stringify({ evt: "recovery", kind: action === "claimHostTransfer" ? "transfer" : "recover", outcome: recoveryOutcome(status, idempotent) });
}
