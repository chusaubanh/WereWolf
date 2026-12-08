const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };
const MANAGED_TTL_MS = 24 * 60 * 60 * 1000;
const MANAGED_STATE = "nextjs-room";
const MANAGED_SOCKET = "nextjs-updates";

function managedRequest(request, env) {
  const secret = env.WEREWOLF_V2_SECRET;
  return Boolean(secret && request.headers.get("Authorization") === `Bearer ${secret}`);
}

function managedJson(body, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function corsHeaders(env, request) {
  const origin = request.headers.get("Origin");
  const configured = (env.ALLOWED_ORIGINS || "*").split(",").map((s) => s.trim()).filter(Boolean);
  let allow = "*";
  if (!configured.includes("*")) {
    allow = origin && configured.includes(origin) ? origin : configured[0];
  }
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

const ROLE_TABLE = {
  5: ["werewolf", "seer", "witch", "villager", "villager"],
  6: ["werewolf", "werewolf", "seer", "witch", "villager", "villager"],
  7: ["werewolf", "werewolf", "seer", "witch", "hunter", "villager", "villager"],
  8: ["werewolf", "werewolf", "seer", "witch", "hunter", "villager", "villager", "villager"],
  9: ["werewolf", "werewolf", "werewolf", "seer", "witch", "hunter", "villager", "villager", "villager"],
  10: ["werewolf", "werewolf", "werewolf", "seer", "witch", "hunter", "villager", "villager", "villager", "villager"],
};

function rolesFor(n) {
  if (ROLE_TABLE[n]) return ROLE_TABLE[n].slice();
  const out = [];
  const wolves = Math.max(1, Math.floor(n / 4));
  for (let i = 0; i < wolves; i++) out.push("werewolf");
  if (n - wolves >= 3) out.push("seer");
  if (n - wolves >= 4) out.push("witch");
  while (out.length < n) out.push("villager");
  return out.slice(0, n);
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

const SQL_CREATE_ROOM =
  "CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY CHECK (id = 1), code TEXT NOT NULL, phase TEXT NOT NULL DEFAULT 'lobby', day INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT '{}', updated_at INTEGER NOT NULL DEFAULT 0, host_token TEXT)";

const SQL_CREATE_PLAYERS =
  "CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT, alive INTEGER NOT NULL DEFAULT 1, joined_at INTEGER NOT NULL)";

export class Room {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sql = state.storage.sql;

    this.sql.exec(SQL_CREATE_ROOM);
    this.sql.exec(SQL_CREATE_PLAYERS);
    try {
      this.sql.exec("ALTER TABLE room ADD COLUMN host_token TEXT");
    } catch (_) {}

    try {
      this.state.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    } catch (_) {}
  }

  loadRoom() {
    const row = this.sql
      .exec("SELECT code, phase, day, state, updated_at, host_token FROM room WHERE id = 1")
      .toArray()[0];
    const players = this.sql
      .exec("SELECT id, name, role, alive, joined_at FROM players ORDER BY joined_at")
      .toArray();
    return {
      code: row ? row.code : null,
      phase: row ? row.phase : "lobby",
      day: row ? row.day : 0,
      state: row ? JSON.parse(row.state) : {},
      updatedAt: row ? row.updated_at : 0,
      hostToken: row ? row.host_token : null,
      players: players.map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role,
        alive: !!p.alive,
        joined_at: p.joined_at,
      })),
    };
  }

  // Role is only revealed to the player who owns it.
  stateFor(viewerId) {
    const room = this.loadRoom();
    return {
      code: room.code,
      phase: room.phase,
      day: room.day,
      state: room.state,
      updatedAt: room.updatedAt,
      hostId: room.hostToken,
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        alive: p.alive,
        joined_at: p.joined_at,
        role: viewerId && p.id === viewerId ? p.role : null,
      })),
    };
  }

  ensureRoom(code) {
    const row = this.sql.exec("SELECT code FROM room WHERE id = 1").toArray()[0];
    if (!row) {
      this.sql.exec(
        "INSERT INTO room (id, code, phase, day, state, updated_at, host_token) VALUES (1, ?, 'lobby', 0, '{}', ?, NULL)",
        code,
        Date.now(),
      );
    }
  }

  setPhase(phase, day) {
    this.sql.exec(
      "UPDATE room SET phase = ?, day = COALESCE(?, day), updated_at = ? WHERE id = 1",
      phase,
      day === undefined ? null : day,
      Date.now(),
    );
  }

  send(ws, payload) {
    try {
      ws.send(JSON.stringify(payload));
    } catch (_) {}
  }

  broadcastState() {
    for (const ws of this.state.getWebSockets()) {
      const att = this.attachment(ws);
      this.send(ws, {
        type: "state",
        room: this.stateFor(att.playerId || null),
        you: { playerId: att.playerId || null, isHost: this.isHost(att.playerId) },
      });
    }
  }

  attachment(ws) {
    try {
      return ws.deserializeAttachment() || {};
    } catch (_) {
      return {};
    }
  }

  isHost(playerId) {
    if (!playerId) return false;
    const row = this.sql.exec("SELECT host_token FROM room WHERE id = 1").toArray()[0];
    return !!row && row.host_token === playerId;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.searchParams.get("managed") === "1") return this.managedRoom(request, url);
    const code = (url.pathname.match(/\/rooms\/([A-Za-z0-9]{3,12})\//) || [])[1] || "ROOM";
    this.ensureRoom(code.toUpperCase());

    if (request.headers.get("Upgrade") !== "websocket") {
      // Public view: no roles, no host token
      return new Response(JSON.stringify(this.stateFor(null)), { headers: JSON_HEADERS });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.state.acceptWebSocket(server);
    this.send(server, {
      type: "state",
      room: this.stateFor(null),
      you: { playerId: null, isHost: false },
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  async managedRoom(request, url) {
    if (url.pathname.endsWith("/ws")) {
      if (request.method !== "GET" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return managedJson({ error: "upgrade_required" }, 426);
      }
      const { 0: client, 1: server } = new WebSocketPair();
      this.state.acceptWebSocket(server, [MANAGED_SOCKET]);
      this.send(server, { type: "ready" });
      return new Response(null, { status: 101, webSocket: client });
    }

    if (!managedRequest(request, this.env)) return managedJson({ error: "unauthorized" }, 401);

    if (request.method === "GET") {
      const snapshot = await this.state.storage.get(MANAGED_STATE);
      if (!snapshot || snapshot.expiresAt <= Date.now()) return managedJson({ error: "not_found" }, 404);
      return managedJson({ raw: snapshot.raw });
    }

    if (request.method !== "PUT") return managedJson({ error: "method_not_allowed" }, 405);
    const body = await request.json().catch(() => null);
    if (!body || !(body.previous === null || typeof body.previous === "string") ||
        typeof body.next !== "string" || typeof body.notify !== "boolean" ||
        new TextEncoder().encode(body.next).byteLength > 1_000_000) {
      return managedJson({ error: "invalid_snapshot" }, 400);
    }

    const committed = await this.state.storage.transaction(async (txn) => {
      const snapshot = await txn.get(MANAGED_STATE);
      const now = Date.now();
      const current = snapshot && snapshot.expiresAt > now ? snapshot.raw : null;
      if (current !== body.previous) return false;
      await txn.put(MANAGED_STATE, { raw: body.next, expiresAt: now + MANAGED_TTL_MS });
      return true;
    });
    if (!committed) return managedJson({ error: "snapshot_changed" }, 409);
    if (body.notify) {
      for (const ws of this.state.getWebSockets(MANAGED_SOCKET)) this.send(ws, { type: "changed" });
    }
    return managedJson({ ok: true });
  }

  async webSocketMessage(ws, raw) {
    if (this.state.getTags(ws).includes(MANAGED_SOCKET)) return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (_) {
      return this.send(ws, { type: "error", error: "invalid_json" });
    }

    const att = this.attachment(ws);
    const selfId = String(msg.playerId || att.playerId || "").slice(0, 64);

    switch (msg && msg.type) {
      case "join": {
        const playerId = String(msg.playerId || "").slice(0, 64);
        const name = String(msg.name || "Nguoi choi").slice(0, 32);
        if (!playerId) return this.send(ws, { type: "error", error: "playerId_required" });

        this.sql.exec(
          "INSERT INTO players (id, name, role, alive, joined_at) VALUES (?, ?, NULL, 1, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name",
          playerId,
          name,
          Date.now(),
        );
        // First player to join becomes host
        this.sql.exec(
          "UPDATE room SET host_token = ? WHERE id = 1 AND (host_token IS NULL OR host_token = '')",
          playerId,
        );
        try {
          ws.serializeAttachment({ playerId: playerId });
        } catch (_) {}
        return this.broadcastState();
      }

      case "start": {
        const room = this.loadRoom();
        if (!this.isHost(selfId)) return this.send(ws, { type: "error", error: "host_only" });
        if (room.phase !== "lobby") return this.send(ws, { type: "error", error: "already_started" });
        if (room.players.length < 5) return this.send(ws, { type: "error", error: "need_5_players" });

        const roles = shuffle(rolesFor(room.players.length));
        room.players.forEach((p, i) => {
          this.sql.exec("UPDATE players SET role = ?, alive = 1 WHERE id = ?", roles[i], p.id);
        });
        this.setPhase("night", 1);
        return this.broadcastState();
      }

      case "action": {
        const room = this.loadRoom();
        if (room.phase === "lobby") return this.send(ws, { type: "error", error: "not_started" });
        if (!selfId) return this.send(ws, { type: "error", error: "playerId_required" });

        const me = room.players.filter((p) => p.id === selfId)[0];
        if (!me) return this.send(ws, { type: "error", error: "not_in_room" });
        if (!me.alive) return this.send(ws, { type: "error", error: "player_dead" });

        const entry = {
          playerId: selfId,
          action: String(msg.action || "").slice(0, 32),
          target: msg.target ? String(msg.target).slice(0, 64) : null,
          at: Date.now(),
        };
        this.sql.exec(
          "UPDATE room SET state = json_set(state, '$.lastAction', json(?)), updated_at = ? WHERE id = 1",
          JSON.stringify(entry),
          Date.now(),
        );
        return this.broadcastState();
      }

      case "phase": {
        const room = this.loadRoom();
        if (!this.isHost(selfId)) return this.send(ws, { type: "error", error: "host_only" });
        const next = String(msg.phase || "");
        if (["lobby", "night", "day", "vote", "ended"].indexOf(next) === -1) {
          return this.send(ws, { type: "error", error: "invalid_phase" });
        }
        this.setPhase(next, next === "night" ? room.day + 1 : room.day);
        return this.broadcastState();
      }

      case "leave": {
        if (!selfId) return this.send(ws, { type: "error", error: "playerId_required" });
        this.sql.exec("DELETE FROM players WHERE id = ?", selfId);
        // Hand the host role to the next player, if any
        this.sql.exec(
          "UPDATE room SET host_token = (SELECT id FROM players ORDER BY joined_at LIMIT 1) WHERE id = 1 AND host_token = ?",
          selfId,
        );
        return this.broadcastState();
      }

      case "ping":
        return this.send(ws, { type: "pong", at: Date.now() });

      default:
        return this.send(ws, { type: "error", error: "unknown_type" });
    }
  }

  async webSocketClose(ws, code, reason, wasClean) {
    try {
      ws.close(code, reason);
    } catch (_) {}
  }

  async webSocketError(ws, error) {
    try {
      ws.close(1011, "error");
    } catch (_) {}
  }
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(env, request);
    const json = (body, status) =>
      new Response(JSON.stringify(body), {
        status: status || 200,
        headers: { ...cors, ...JSON_HEADERS },
      });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/" || path === "/api/health") {
      return json({
        ok: true,
        service: "werewolf-ws",
        transport: "websocket",
        rolePrivacy: true,
        hostAuth: true,
        managedRooms: Boolean(env.WEREWOLF_V2_SECRET),
        time: new Date().toISOString(),
      });
    }

    const m = path.match(/^\/api\/rooms\/([A-Za-z0-9]{3,12})\/(ws|state)$/);
    if (!m) return json({ error: "not_found", path: path }, 404);

    if (m[2] === "ws") {
      const origin = request.headers.get("Origin");
      const configured = (env.ALLOWED_ORIGINS || "*").split(",").map((s) => s.trim()).filter(Boolean);
      if (!configured.includes("*") && origin && !configured.includes(origin)) {
        return json({ error: "origin_not_allowed" }, 403);
      }
    }

    const code = m[1].toUpperCase();
    const managed = url.searchParams.get("managed") === "1";
    if (managed && m[2] === "state" && !managedRequest(request, env)) {
      return managedJson({ error: "unauthorized" }, 401);
    }
    const stub = env.ROOMS.get(env.ROOMS.idFromName(managed ? `nextjs:${code}` : code));
    const res = await stub.fetch(request);

    if (m[2] === "state") {
      const body = await res.text();
      return new Response(body, { status: res.status, headers: { ...cors, ...JSON_HEADERS, "Cache-Control": "no-store" } });
    }
    return res;
  },
};
