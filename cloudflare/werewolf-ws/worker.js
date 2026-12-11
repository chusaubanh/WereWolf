// Managed-only Worker: the Next.js server stores room snapshots here (bearer) and browsers receive
// "ready"/"changed" invalidation signals over a ticket-gated WebSocket. No game logic lives here.
const MANAGED_TTL_MS = 24 * 60 * 60 * 1000;
const MANAGED_STATE = "nextjs-room";
const MANAGED_SOCKET = "nextjs-updates";
const LIMITER = "limiter";
const SUBPROTOCOL = "werewolf-v1";
const MAX_SOCKETS = 40;
const MAX_FRAME_BYTES = 64;
const MAX_TICKET_LIFETIME_MS = 10 * 60_000;
const DEV_ORIGINS = ["http://127.0.0.1:3000", "http://localhost:3000"];
const encoder = new TextEncoder();

const respond = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unbase64url = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

// Compare SHA-256 digests so the comparison is constant time whatever the input lengths.
async function managedRequest(request, env) {
  const secret = env.WEREWOLF_V2_SECRET;
  if (!secret) return false;
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(request.headers.get("Authorization") ?? "")),
    crypto.subtle.digest("SHA-256", encoder.encode(`Bearer ${secret}`)),
  ]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// Ticket = base64url(JSON {c: code, e: expiresAtMs, n: nonce}) "." base64url(HMAC-SHA256(secret, "werewolf-ws-ticket-v1|" + payload))
async function validTicket(ticket, code, env) {
  try {
    const [payload, signature, extra] = ticket.split(".");
    if (!payload || !signature || extra !== undefined || !env.WEREWOLF_V2_SECRET) return false;
    const key = await crypto.subtle.importKey("raw", encoder.encode(env.WEREWOLF_V2_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("HMAC", key, unbase64url(signature), encoder.encode(`werewolf-ws-ticket-v1|${payload}`)))) return false;
    const claim = JSON.parse(new TextDecoder().decode(unbase64url(payload)));
    const left = claim.e - Date.now();
    return claim.c === code && Number.isFinite(left) && left > 0 && left <= MAX_TICKET_LIFETIME_MS;
  } catch {
    return false;
  }
}

function originAllowed(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return true; // non-browser client: the ticket is the authorization
  const configured = env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean) : DEV_ORIGINS;
  return configured.includes(origin);
}

export class Room {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    try {
      this.state.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    } catch (_) {}
  }

  send(ws, payload) {
    try {
      ws.send(JSON.stringify(payload));
    } catch (_) {}
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.searchParams.get("managed") !== "1") return respond({ error: "gone" }, 410);
    if (url.pathname === "/api/limits") return this.limit(request);
    if (url.pathname.endsWith("/ws")) {
      if (request.method !== "GET" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return respond({ error: "upgrade_required" }, 426);
      }
      if (this.state.getWebSockets(MANAGED_SOCKET).length >= MAX_SOCKETS) return respond({ error: "too_many_connections" }, 429);
      const { 0: client, 1: server } = new WebSocketPair();
      this.state.acceptWebSocket(server, [MANAGED_SOCKET]);
      this.send(server, { type: "ready" });
      return new Response(null, { status: 101, webSocket: client, headers: { "Sec-WebSocket-Protocol": SUBPROTOCOL } });
    }

    if (!(await managedRequest(request, this.env))) return respond({ error: "unauthorized" }, 401);

    if (request.method === "GET") {
      const snapshot = await this.state.storage.get(MANAGED_STATE);
      if (!snapshot || snapshot.expiresAt <= Date.now()) return respond({ error: "not_found" }, 404);
      return respond({ raw: snapshot.raw });
    }

    if (request.method !== "PUT") return respond({ error: "method_not_allowed" }, 405);
    const body = await request.json().catch(() => null);
    if (!body || !(body.previous === null || typeof body.previous === "string") ||
        typeof body.next !== "string" || typeof body.notify !== "boolean" ||
        encoder.encode(body.next).byteLength > 1_000_000) {
      return respond({ error: "invalid_snapshot" }, 400);
    }

    const committed = await this.state.storage.transaction(async (txn) => {
      const snapshot = await txn.get(MANAGED_STATE);
      const now = Date.now();
      const current = snapshot && snapshot.expiresAt > now ? snapshot.raw : null;
      if (current !== body.previous) return false;
      await txn.put(MANAGED_STATE, { raw: body.next, expiresAt: now + MANAGED_TTL_MS });
      return true;
    });
    if (!committed) return respond({ error: "snapshot_changed" }, 409);
    if (body.notify) {
      for (const ws of this.state.getWebSockets(MANAGED_SOCKET)) this.send(ws, { type: "changed" });
    }
    return respond({ ok: true });
  }

  // Fixed-window counter; blocked requests count too. Runs in its own "limit:<key>" instance.
  async limit(request) {
    if (!(await managedRequest(request, this.env))) return respond({ error: "unauthorized" }, 401);
    const { limit, windowSec } = await request.json();
    let schedule = 0;
    const entry = await this.state.storage.transaction(async (txn) => {
      const now = Date.now();
      let current = await txn.get(LIMITER);
      if (!current || current.resetAt <= now) {
        current = { count: 0, resetAt: now + windowSec * 1000 };
        schedule = current.resetAt;
      }
      current.count++;
      await txn.put(LIMITER, current);
      return current;
    });
    if (schedule) await this.state.storage.setAlarm(schedule);
    const ok = entry.count <= limit;
    return respond({
      ok,
      remaining: Math.max(0, limit - entry.count),
      retryAfter: ok ? 0 : Math.max(1, Math.ceil((entry.resetAt - Date.now()) / 1000)),
    });
  }

  // Only ever removes the expired limiter entry, never room state.
  async alarm() {
    const entry = await this.state.storage.get(LIMITER);
    if (entry && entry.resetAt <= Date.now()) await this.state.storage.delete(LIMITER);
  }

  async webSocketMessage(ws, raw) {
    if (!this.state.getTags(ws).includes(MANAGED_SOCKET)) return ws.close(1008, "gone");
    const size = typeof raw === "string" ? encoder.encode(raw).byteLength : raw.byteLength;
    if (size > MAX_FRAME_BYTES) ws.close(1009, "too_big");
  }

  async webSocketClose(ws, code) {
    try {
      ws.close(code >= 1000 && code < 5000 && ![1005, 1006, 1015].includes(code) ? code : 1000);
    } catch (_) {}
  }

  async webSocketError(ws) {
    try {
      ws.close(1011, "error");
    } catch (_) {}
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method === "OPTIONS") return new Response(null, { status: 204 });

    if (path === "/" || path === "/api/health") {
      if (request.method !== "GET") return respond({ error: "method_not_allowed" }, 405);
      return respond({ ok: true, service: "werewolf-ws", managedRooms: Boolean(env.WEREWOLF_V2_SECRET) });
    }

    const managed = url.searchParams.get("managed") === "1";

    if (path === "/api/limits") {
      if (request.method !== "POST") return respond({ error: "method_not_allowed" }, 405);
      if (!managed) return respond({ error: "gone" }, 410);
      if (!(await managedRequest(request, env))) return respond({ error: "unauthorized" }, 401);
      const body = await request.json().catch(() => null);
      if (!body || !/^[0-9a-f]{64}$/.test(body.key) || !Number.isInteger(body.limit) || body.limit < 1 || body.limit > 10_000 ||
          !Number.isInteger(body.windowSec) || body.windowSec < 1 || body.windowSec > 3600) {
        return respond({ error: "invalid_limit" }, 400);
      }
      const stub = env.ROOMS.get(env.ROOMS.idFromName(`limit:${body.key}`));
      return stub.fetch(new Request(request.url, {
        method: "POST", headers: request.headers, body: JSON.stringify({ limit: body.limit, windowSec: body.windowSec }),
      }));
    }

    if (path.startsWith("/api/rooms/") && !managed) return respond({ error: "gone" }, 410);
    const m = path.match(/^\/api\/rooms\/([A-Z0-9]{4})\/(ws|state)$/);
    if (!m) return respond({ error: "not_found" }, 404);
    const [, code, channel] = m;

    if (channel === "state") {
      if (request.method !== "GET" && request.method !== "PUT") return respond({ error: "method_not_allowed" }, 405);
      if (!(await managedRequest(request, env))) return respond({ error: "unauthorized" }, 401);
    } else {
      if (request.method !== "GET" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return respond({ error: "upgrade_required" }, 426);
      }
      if (!originAllowed(request, env)) return respond({ error: "origin_not_allowed" }, 403);
      const offered = (request.headers.get("Sec-WebSocket-Protocol") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      const ticket = offered.length === 2 && offered[0] === SUBPROTOCOL ? offered[1] : "";
      if (!ticket || !(await validTicket(ticket, code, env))) return respond({ error: "unauthorized" }, 401);
    }
    return env.ROOMS.get(env.ROOMS.idFromName(`nextjs:${code}`)).fetch(request);
  },
};
