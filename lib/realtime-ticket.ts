import { createHmac, randomBytes } from "node:crypto";

export const TICKET_TTL_MS = 5 * 60_000;

// Handshake credential for the Worker /ws route. Format is verified by cloudflare/werewolf-ws/worker.js.
export function realtimeTicket(code: string, secret: string, now = Date.now()) {
  const expiresAt = now + TICKET_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ c: code, e: expiresAt, n: randomBytes(16).toString("base64url") })).toString("base64url");
  const signature = createHmac("sha256", secret).update(`werewolf-ws-ticket-v1|${payload}`).digest("base64url");
  return { ticket: `${payload}.${signature}`, expiresAt };
}
