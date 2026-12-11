// Browser side of a host claim (recoverHost / claimHostTransfer): the pending record that lets a lost response be resolved.
// The recovery or transfer code the user typed is never stored; only the values the NEW host will own.
import { api, ApiError, hostKey, readHostStorage, removeHostStorage, writeHostStorage } from "./client";

export const PENDING_MAX_AGE = 10 * 60_000;
export type PendingClaim = { opId: string; nextHostToken: string; nextRecoveryCode: string; action: "recoverHost" | "claimHostTransfer"; ts: number };
export const claimKey = (code: string) => `masoi:claim:${code}`;

export function readPending(code: string): PendingClaim | null {
  try {
    const value = JSON.parse(readHostStorage(claimKey(code)) ?? "null");
    return value && typeof value.opId === "string" && typeof value.nextHostToken === "string" && typeof value.nextRecoveryCode === "string"
      && (value.action === "recoverHost" || value.action === "claimHostTransfer") && typeof value.ts === "number" ? value : null;
  } catch {
    return null;
  }
}
export const writePending = (code: string, pending: PendingClaim) => writeHostStorage(claimKey(code), JSON.stringify(pending));
export const clearPending = (code: string) => removeHostStorage(claimKey(code));

export function pendingCodes() {
  const found = new Set<string>();
  for (const area of [() => localStorage, () => sessionStorage]) {
    try { for (const key of Object.keys(area())) if (/^masoi:claim:[A-Z0-9]{4}$/.test(key)) found.add(key.slice(-4)); } catch {}
  }
  return [...found];
}

// "host": the claim committed. "no": it did not (yet). "unknown": could not reach the server.
export async function probeClaim(code: string, nextHostToken: string): Promise<"host" | "no" | "unknown"> {
  try {
    const room = await api<{ as: string }>("GET", nextHostToken, undefined, `?code=${code}`, AbortSignal.timeout(8_000));
    return room.as === "host" ? "host" : "no";
  } catch (error) {
    return error instanceof ApiError && error.status < 500 && error.status !== 429 ? "no" : "unknown";
  }
}

export function adoptHost(code: string, token: string) {
  const stored = writeHostStorage(hostKey(code), token);
  writeHostStorage("masoi:lastHost", code);
  return stored;
}
