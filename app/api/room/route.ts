import { NextRequest, NextResponse } from "next/server";
import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { kv } from "@/lib/store";
import { realtimeTicket } from "@/lib/realtime-ticket";
import { AsyncLocalStorage } from "node:async_hooks";
import { checkLimit, clientIp, type Bucket, type LimitResult } from "@/lib/rate-limit";
import { recoveryLine, roomApiLine } from "@/lib/telemetry";
import { reviewSecret } from "@/lib/secret";
import { generateCode, isHostToken, isOpId, normalizeCode } from "@/lib/recovery-code";
import { makeVerifier, matchesVerifier, newInstanceId, recoveryKeys, transferTtl, type RecoveryVerifier } from "@/lib/recovery";
import { MAX_PLAYERS, MIN_ROOM_PLAYERS, shuffleRoles, type RoleId } from "@/lib/roles";
import { activeCupidFaction, addLog, newGame, normalize, type GameState, type Roles } from "@/lib/game";
import { dealDoubleFace, doubleFaceAbilities, doubleFaceFaction } from "@/lib/double-face";
import { applyConsoleCommand, manualConsole, parseConsoleCommand } from "@/lib/manual-console";
import {
  applyManualOverride,
  commitManualNight,
  initManualNightDraft,
  previewManualNight,
  recordManualAction,
  resolvePlayerRole,
  startManualNextNight,
  toPublicGameState,
  type ManualNightDraft,
  type ManualOverrideInput,
  type ManualRecordInput,
  type PublicGameState,
} from "@/lib/manual";
import { parseDayDecision, resolveDayDecision, reviewDayAction, type DayDraft } from "@/lib/manual-day";
import { buildRecap, confirmedWinner, deathFact, recordStory, type CommittedStory, type FinishedGameSnapshot, type StoryFact } from "@/lib/recap";
import { asLegacyPublication, freezeChronicle, isLegacyRecap, isPublishedChronicle, type ChronicleIdentity, type ChroniclePreview, type LegacyPublication, type PublishedChronicleV1 } from "@/lib/chronicle";
import { committedIdentityChanges, committedInvestigations } from "@/lib/chronicle-events";
import { readMatchConfig, validateDeck, type DeckConfig, type LobbyDeck, type PublicLobbySettings } from "@/lib/deck";

interface Seat {
  token: string;
  name: string;
}

interface Room {
  code: string;
  hostToken: string;
  seatCount: number;
  status: "lobby" | "dealt";
  roles: Roles | null;
  gameNo: number;
  createdAt: number;
  seats: Record<string, Seat>;
  game: GameState | null;
  gameRevision: number;
  guided?: unknown; // legacy rooms only: detected, never read
  manualV2?: boolean;
  manualDraft?: ManualNightDraft | null;
  dayDraft?: DayDraft;
  dayReceipts?: string[];
  manualReceipts?: Record<string, string>;
  publicState?: PublicGameState | null;
  story?: CommittedStory;
  chronicle?: ChronicleIdentity;
  finished?: FinishedGameSnapshot | PublishedChronicleV1 | LegacyPublication;
  lastSettings?: DeckConfig;
  deckDraft?: DeckConfig;
  deckRevision?: number;
  rosterRevision?: number;
  dealReceipt?: string;
  rematchReceipt?: string;
  rematchRevision?: number;
  lastOp?: { id: string; action: string; gameRevision: number } | null;
  // Host credentials. Never part of any game revision or receipt; none of it is sent to clients except the allowlisted GET fields.
  roomInstanceId?: string;
  hostEpoch?: number;
  recovery?: RecoveryVerifier;
  transfer?: { verifier: string; expiresAt: number };
}

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const MAX_BODY = 262_144;
const MAX_COMMAND = 32_768;
const validToken = (value: string) => /^[A-Za-z0-9_-]{0,128}$/.test(value);
function isHost(room: Room, token: string) {
  const a = Buffer.from(token);
  const b = Buffer.from(room.hostToken ?? "");
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}
// Explicit allowlist: a new Room field never reaches the host by accident.
const hostRoomView = (room: Room, lobbyDeck?: LobbyDeck) => ({
  code: room.code, seatCount: room.seatCount, status: room.status, roles: room.roles, gameNo: room.gameNo,
  createdAt: room.createdAt, lastSettings: room.lastSettings, ...(lobbyDeck && { lobbyDeck }),
});
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
// Per-request counters for the structured log line (lib/telemetry.ts); never holds request content.
const requestMeta = new AsyncLocalStorage<{ cas: number; limited?: Bucket }>();
const NO_RECOVERY = "Chưa bật khôi phục quyền quản trò trên máy chủ.";
const DENIED = "Mã không đúng hoặc đã hết hạn.";
const LEGACY_GUIDED = "Ván này dùng chế độ cũ, hãy tạo ván mới.";
const fail = (message: string, status = 400) => json({ error: message }, status);
// null when allowed. A limited request is never reported as "room not found".
function blocked(result: LimitResult, bucket: Bucket) {
  if (result.ok) return null;
  const meta = requestMeta.getStore();
  if (meta) meta.limited = bucket;
  if (result.unavailable) return fail("Hệ thống tạm bận, thử lại sau ít phút.", 503);
  return NextResponse.json({ error: `Bạn thao tác quá nhanh. Thử lại sau ${result.retryAfter} giây.`, retryAfter: result.retryAfter },
    { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(result.retryAfter) } });
}
const cleanCode = (value: unknown) => {
  const code = typeof value === "string" ? value.trim().toUpperCase() : "";
  return /^[A-Z0-9]{4}$/.test(code) ? code : "";
};
const roomKey = (code: string) => `masoi:room:${code}`;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

async function loadRoom(raw: string, key: string): Promise<Room> {
  const room = JSON.parse(raw) as Room;
  if (room.seats) return room;
  const store = kv();
  const [seats, game] = await Promise.all([
    store.legacySeats(`${key}:seats`),
    room.status === "dealt" ? store.read(`${key}:game`) : null,
  ]);
  return {
    ...room,
    seats: Object.fromEntries(Object.entries(seats).map(([id, seat]) => [id, typeof seat === "string" ? JSON.parse(seat) : seat])),
    game: game ? JSON.parse(game) : room.status === "dealt" ? newGame() : null,
    gameRevision: 0,
  };
}

export async function GET(req: NextRequest) {
  return observed(req, undefined, () => readRoom(req));
}

export async function POST(req: NextRequest) {
  // Peek at the action only to name the log line; the handler parses the body itself and the line allowlists the value.
  const action = await req.clone().json().then((body) => (object(body) ? body.action : undefined), () => undefined);
  return observed(req, action, () => writeRoom(req));
}

async function observed(req: NextRequest, action: unknown, run: () => Promise<NextResponse>) {
  const started = Date.now();
  const meta: { cas: number; limited?: Bucket } = { cas: 0 };
  const response = await requestMeta.run(meta, run);
  console.info(roomApiLine({ method: req.method, action, status: response.status, ms: Date.now() - started, ...meta }));
  if (action === "recoverHost" || action === "claimHostTransfer") {
    const idempotent = response.status === 200 && await response.clone().json().then((body) => body?.idempotent === true, () => false);
    console.info(recoveryLine(action, response.status, idempotent));
  }
  return response;
}

async function readRoom(req: NextRequest) {
  try {
    const token = req.headers.get("x-token") ?? "";
    if (!validToken(token)) return fail("Mã thiết bị không hợp lệ.");
    const code = cleanCode(req.nextUrl.searchParams.get("code"));
    if (!code) return fail("Mã phòng gồm 4 ký tự.");
    const key = roomKey(code);
    const store = kv();
    const ip = clientIp(req.headers);
    const raw = await store.read(key);
    if (raw === null) return blocked(await checkLimit("lookupMiss", [ip]), "lookupMiss") ?? fail("Không tìm thấy phòng. Kiểm tra lại mã.", 404);
    const current = await loadRoom(raw, key);
    // One limiter call per read: authRead for the host and seated players, guestRead for everyone else.
    const known = isHost(current, token) || Object.values(current.seats).some((seat) => token && seat.token === token);
    const readLimited = blocked(await checkLimit(known ? "authRead" : "guestRead", known ? [token, code] : [ip, code]), known ? "authRead" : "guestRead");
    if (readLimited) return readLimited;
    const { seats, game, gameRevision, guided, manualV2, manualDraft, dayDraft, publicState, story } = current;
    const room = current;
    const serverNow = Date.now();
    const names = Object.fromEntries(Object.entries(seats).map(([id, seat]) => [id, seat.name]));
    // Only the host and seated players get a socket ticket; guests keep polling.
    const realtimeFor = () => {
      const url = store.realtimeUrl?.(key);
      const secret = process.env.WEREWOLF_V2_SECRET;
      return url && secret ? { url, ...realtimeTicket(code, secret) } : undefined;
    };
    const version = { gameNo: room.gameNo, publicRevision: publicState?.publicRevision ?? 0 };
    const published = manualV2 && room.status === "dealt" && publicState?.gameNo === room.gameNo
      && publicState.status === "finished" && publicState.announcement?.kind === "win" && !game?.pendingHunter;
    const recap = () => publishedRecap(room, names);

    if (isHost(current, token)) {
      const withGame = req.nextUrl.searchParams.get("game") === "1";
      const winner = withGame && manualV2 && !published && game && room.roles ? confirmedWinner(game, room.roles) : null;
      return json({
        as: "host",
        room: hostRoomView(current, room.status === "lobby" ? roomDeck(current) : undefined),
        seats: names,
        game: withGame ? game : undefined,
        gameRevision,
        legacyGuided: guided ? true : undefined,
        manualV2: Boolean(manualV2),
        manualDraft: withGame ? manualDraft ?? null : undefined,
        nightConsole: withGame && game && room.roles && manualDraft && game.phase.kind === "night" ? manualConsole(game, room.roles, manualDraft) : undefined,
        nightReview: withGame && game && room.roles && manualDraft && manualDraft.previewedRevision === manualDraft.revision
          ? previewManualNight(game, room.roles, manualDraft) : undefined,
        dayDraft: withGame && dayDraft?.day === game?.phase.n ? dayDraft : undefined,
        publicState: publicState ?? null,
        finished: withGame ? recap() : undefined,
        finishReview: winner && game && room.roles ? {
          ...buildRecap(game, room.roles, names, story, winner, version), publication: "preview",
        } satisfies ChroniclePreview : undefined,
        serverNow,
        realtime: realtimeFor(),
        recovery: { configured: Boolean(current.recovery) },
        hostEpoch: current.hostEpoch ?? 0,
        transfer: current.transfer && current.transfer.expiresAt > serverNow ? { expiresAt: current.transfer.expiresAt } : null,
      });
    }

    const mine = Object.entries(seats).find(([, seat]) => token && seat.token === token);
    const mySeat = mine ? Number(mine[0]) : null;
    const inCupidFaction = mySeat !== null && room.status === "dealt" && game && room.roles
      && activeCupidFaction(game, room.roles).includes(mySeat);
    const partnerSeat = inCupidFaction && mySeat !== null && game.lovers?.includes(mySeat)
      ? game.lovers.find((seat) => seat !== mySeat)
      : undefined;
    const doubleFace = room.status === "dealt" ? game?.doubleFace : undefined;
    const partnerHand = partnerSeat === undefined ? undefined : doubleFace?.hands[partnerSeat];
    const partnerAbilities = partnerHand ? doubleFaceAbilities(partnerHand) : undefined;
    const partnerRole = partnerSeat === undefined || doubleFace ? null : resolvePlayerRole(room.roles, game, partnerSeat);
    const myHand = mySeat === null ? undefined : doubleFace?.hands[mySeat];
    return json({
      as: "player",
      status: room.status,
      seatCount: room.seatCount,
      gameNo: room.gameNo,
      seats: names,
      mySeat,
      myName: mine?.[1].name ?? null,
      ...(room.status === "lobby" && mine && { lobbySettings: publicLobbySettings(current) }),
      realtime: mine ? realtimeFor() : undefined,
      legacyGuided: guided ? true : undefined,
      publicState: manualV2 && room.status === "dealt" ? playerPublicState(publicState, game) : undefined,
      finished: mine && mySeat !== null && room.roles?.[String(mySeat)] ? recap() : undefined,
      myRole: room.status === "dealt" && mine && !doubleFace ? resolvePlayerRole(room.roles ?? null, game, mySeat) : null,
      ...(doubleFace && myHand && {
        myHand,
        ruleset: doubleFace.ruleset,
        ...(doubleFace.ruleset === "double-public-role" && {
          publicRoles: Object.fromEntries(Object.entries(doubleFace.hands).map(([seat, hand]) => [seat, hand[0]])),
        }),
      }),
      ...(inCupidFaction && { myFaction: "cupid" }),
      ...(partnerRole && { partner: { seat: partnerSeat, role: partnerRole } }),
      ...(partnerAbilities && { partnerAbilities: { seat: partnerSeat, roles: partnerAbilities } }),
      ...(game?.phase.kind === "day" && game.ultimate?.ghostClue && { ghostClue: game.ultimate.ghostClue }),
      ...(mySeat !== null && game?.phase.kind === "day" && game.ultimate?.banished === mySeat && { banished: true }),
      ...(mySeat !== null && game?.phase.kind === "day" && game.ultimate?.silenced === mySeat && { silenced: true }),
    });
  } catch (error) {
    console.error(error);
    return fail("Không tải được phòng. Kiểm tra kết nối rồi thử lại.", 500);
  }
}

async function writeRoom(req: NextRequest) {
  try {
    const token = req.headers.get("x-token") ?? "";
    if (!validToken(token)) return fail("Mã thiết bị không hợp lệ.");
    if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return fail("Yêu cầu không hợp lệ.", 415);
    if (Number(req.headers.get("content-length")) > MAX_BODY) return fail("Yêu cầu quá lớn.", 413);
    const text = await req.text();
    const size = Buffer.byteLength(text);
    if (size > MAX_BODY) return fail("Yêu cầu quá lớn.", 413);
    let body: unknown;
    try { body = JSON.parse(text); } catch { return fail("Yêu cầu không hợp lệ."); }
    if (!object(body)) return fail("Yêu cầu không hợp lệ.");
    if (body.action !== "saveGame" && size > MAX_COMMAND) return fail("Yêu cầu quá lớn.", 413);
    const store = kv();
    if (body.action === "create") {
      const createLimited = blocked(await checkLimit("create", [clientIp(req.headers)]), "create");
      if (createLimited) return createLimited;
      if (body.mode !== undefined && body.mode !== "manual") return fail("Bộ bài không hợp lệ.");
      const seatCount = body.seatCount ?? 10;
      if (!validSeatCount(seatCount)) return fail(`Số ghế phải từ 3 đến ${MAX_PLAYERS}.`);
      const hostToken = randomBytes(32).toString("base64url");
      const roomInstanceId = newInstanceId();
      const recoveryCode = recoveryKeys() ? generateCode() : undefined;
      const recovery = recoveryCode ? makeVerifier("recovery", roomInstanceId, recoveryCode) ?? undefined : undefined;
      for (let i = 0; i < 20; i++) {
        const code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
        const room: Room = {
          code, hostToken, seatCount, status: "lobby", roles: null, gameNo: 0, createdAt: Date.now(),
          seats: {}, game: null, gameRevision: 0, roomInstanceId, hostEpoch: 0, ...(recovery && { recovery }),
        };
        if (await store.compareAndSet(roomKey(code), null, JSON.stringify(room))) {
          return json({ code, hostToken, recoveryConfigured: Boolean(recovery), ...(recovery && { recoveryCode }) });
        }
      }
      return fail("Không tạo được mã phòng, thử lại.", 503);
    }

    const code = cleanCode(body.code);
    if (!code) return fail("Mã phòng gồm 4 ký tự.");
    const key = roomKey(code);
    if ((body.action === "seat" || body.action === "leave") && token) {
      const [perDevice, perRoom] = await Promise.all([checkLimit("seat", [token]), checkLimit("seatRoom", [code])]);
      const seatLimited = blocked(perDevice, "seat") ?? blocked(perRoom, "seatRoom");
      if (seatLimited) return seatLimited;
    }
    const claim = body.action === "recoverHost" || body.action === "claimHostTransfer";
    if (claim) {
      if (!recoveryKeys()) return fail(NO_RECOVERY, 503);
      // Every attempt counts, successful or not; the three buckets fail closed.
      const ip = clientIp(req.headers);
      const [perRoomIp, perRoom, perIp] = await Promise.all([
        checkLimit("recovery", [code, ip]), checkLimit("recoveryRoom", [code]), checkLimit("recoveryIp", [ip]),
      ]);
      const claimLimited = blocked(perRoomIp, "recovery") ?? blocked(perRoom, "recoveryRoom") ?? blocked(perIp, "recoveryIp");
      if (claimLimited) return claimLimited;
    }
    for (let attempt = 0; attempt < MAX_PLAYERS; attempt++) {
      const raw = await store.read(key);
      // A claim never learns whether the room exists: a missing room looks like a wrong code.
      if (raw === null && claim) return fail(DENIED, 403);
      if (raw === null) return blocked(await checkLimit("lookupMiss", [clientIp(req.headers)]), "lookupMiss") ?? fail("Không tìm thấy phòng. Kiểm tra lại mã.", 404);
      const room = await loadRoom(raw, key);
      if (attempt === 0 && body.action !== "seat" && body.action !== "leave" && !claim) {
        // Host actions from non-hosts end in 403, which would reveal live codes, so they share the enumeration bucket.
        const hostLimited = isHost(room, token)
          ? blocked(await checkLimit("hostMutation", [token, code]), "hostMutation")
          : body.action === "guidedAnswer" || body.action === "guidedNext" ? null : blocked(await checkLimit("lookupMiss", [clientIp(req.headers)]), "lookupMiss");
        if (hostLimited) return hostLimited;
      }
      const result = mutate(room, body, token);
      if (result instanceof NextResponse) return result;
      const { _notify, _readOnly, ...payload } = result as Record<string, unknown> & { _notify?: boolean; _readOnly?: boolean };
      if (_readOnly) return json({ ok: true, ...payload });
      // Old rooms get their instance id inside a committed host mutation, never on a read.
      if (!room.roomInstanceId && isHost(room, token)) room.roomInstanceId = newInstanceId();
      const notify = Boolean(_notify) || ["seat", "leave", "config", "deal", "reset"].includes(String(body.action));
      if (await store.compareAndSet(key, raw, JSON.stringify(room), notify)) return json({ ok: true, ...payload });
      const meta = requestMeta.getStore();
      if (meta) meta.cas++;
    }
    return fail("Phòng vừa thay đổi. Vui lòng thử lại.", 409);
  } catch (error) {
    console.error(error);
    return fail("Không lưu được thay đổi. Kiểm tra kết nối rồi thử lại.", 500);
  }
}

function validSeatCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= MIN_ROOM_PLAYERS && value <= MAX_PLAYERS;
}

const eligibleSeats = (room: Room) => Object.keys(room.seats)
  .filter((seat) => String(Number(seat)) === seat && Number.isInteger(Number(seat)) && Number(seat) >= 1 && Number(seat) <= room.seatCount
    && room.seats[seat].token && room.seats[seat].token !== room.hostToken)
  .sort((a, b) => Number(a) - Number(b));

function roomDeck(room: Room): LobbyDeck {
  const saved = room.deckDraft ?? room.lastSettings;
  return {
    config: readMatchConfig(saved, true),
    ...(saved?.mode === "guided" && { migratedGuided: true }),
    deckRevision: room.deckRevision ?? 0,
    rosterRevision: room.rosterRevision ?? 0,
    eligibleSeats: eligibleSeats(room).length,
  };
}

function publicLobbySettings(room: Room): PublicLobbySettings {
  const { config, deckRevision, rosterRevision, eligibleSeats } = roomDeck(room);
  return {
    deckRevision, rosterRevision, eligibleSeats,
    config: config && {
      deckId: config.deckId, ruleset: config.ruleset, rulesVersion: config.rulesVersion,
      discussionMinutes: config.discussionMinutes, plannedRoleCounts: config.composition,
    },
  };
}

function bumpRoster(room: Room) {
  room.rosterRevision = (room.rosterRevision ?? 0) + 1;
}

function playerPublicState(snapshot: PublicGameState | null | undefined, game: GameState | null) {
  if (!snapshot) return null;
  const { announcement } = snapshot;
  const publicFields = {
    gameNo: snapshot.gameNo,
    publicRevision: snapshot.publicRevision,
    phase: { kind: snapshot.phase.kind, n: snapshot.phase.n },
    deadSeats: snapshot.deadSeats,
    pendingHunter: false,
  };
  if (announcement?.kind === "win" && !game?.pendingHunter) {
    return { ...publicFields, announcement: { kind: "win", winner: announcement.winner }, status: "finished" };
  }
  const publicAnnouncement = announcement?.kind === "night"
    ? { kind: "night", deadSeats: announcement.deadSeats, bearGrowl: announcement.bearGrowl }
    : announcement?.kind === "deaths" ? { kind: "deaths", deadSeats: announcement.deadSeats } : null;
  return { ...publicFields, announcement: publicAnnouncement, status: "playing" };
}

function mutate(room: Room, body: Record<string, unknown>, token: string) {
  if (body.action === "guidedAnswer" || body.action === "guidedNext") return fail(LEGACY_GUIDED, 409);

  if (body.action === "seat" || body.action === "leave") {
    if (!token || token.length > 128) return fail("Mã thiết bị không hợp lệ.");
    if (isHost(room, token)) return fail("Quản trò điều hành phòng và không nhận vai.", 403);
    if ((body.gameNo !== undefined || room.rematchReceipt) && body.gameNo !== room.gameNo) return fail("Ván đã thay đổi.", 409);
    if (room.status !== "lobby") return fail("Ván đang diễn ra. Chờ quản trò mở lại sảnh.", 409);
    if (body.action === "seat") {
      const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ").slice(0, 24) : "";
      const seat = body.seat;
      if (!name) return fail("Hãy nhập tên.");
      if (typeof seat !== "number" || !Number.isInteger(seat) || seat < 1 || seat > room.seatCount) return fail("Ghế không hợp lệ.");
      const occupant = room.seats[String(seat)];
      if (occupant && occupant.token !== token) return fail("Ghế này vừa có người ngồi, chọn ghế khác.", 409);
      if (occupant?.name === name) return { _readOnly: true, seat };
      removeDevice(room, token);
      room.seats[String(seat)] = { token, name };
      bumpRoster(room);
      return { seat };
    }
    if (!removeDevice(room, token)) return { _readOnly: true };
    bumpRoster(room);
    return {};
  }

  if (body.action === "recoverHost" || body.action === "claimHostTransfer") return claimHost(room, body, token);
  if (!isHost(room, token)) return fail("Chỉ quản trò mới làm được việc này.", 403);
  switch (body.action) {
    case "rotateRecovery":
    case "createHostTransfer":
    case "cancelHostTransfer": {
      if (body.action === "cancelHostTransfer") {
        if (!isOpId(body.opId)) return fail("Yêu cầu không hợp lệ.");
        if (!room.transfer) return { _readOnly: true, idempotent: true };
        delete room.transfer;
        return { _notify: true };
      }
      if (!recoveryKeys()) return fail(NO_RECOVERY, 503);
      if (!isOpId(body.opId)) return fail("Yêu cầu không hợp lệ.");
      room.roomInstanceId ??= newInstanceId();
      const rotating = body.action === "rotateRecovery";
      const code = rotating ? normalizeCode(body.nextRecoveryCode) : generateCode();
      const verifier = code && makeVerifier(rotating ? "recovery" : "transfer", room.roomInstanceId, code);
      if (!code || !verifier) return fail("Mã khôi phục không hợp lệ.");
      if (!rotating) {
        const expiresAt = Date.now() + transferTtl();
        room.transfer = { verifier: verifier.verifier, expiresAt };
        return { transferCode: code, expiresAt };
      }
      if (matchesVerifier(room.recovery, "recovery", room.roomInstanceId, code)) return { _readOnly: true, idempotent: true };
      room.recovery = verifier;
      return {};
    }
    case "config": {
      if (body.gameNo !== undefined && body.gameNo !== room.gameNo) return fail("Ván đã thay đổi.", 409);
      if (room.status !== "lobby") return fail("Chỉ đổi số ghế khi đang ở sảnh.", 409);
      const count = body.seatCount;
      if (!validSeatCount(count)) return fail(`Số ghế phải từ 3 đến ${MAX_PLAYERS}.`);
      if (Object.keys(room.seats).some((seat) => Number(seat) > count))
        return fail("Mời người ở ghế vượt giới hạn chuyển chỗ trước khi giảm số ghế.", 409);
      if (room.seatCount === count) return { _readOnly: true };
      room.seatCount = count;
      bumpRoster(room);
      return {};
    }
    case "kick":
      if (body.gameNo !== undefined && body.gameNo !== room.gameNo) return fail("Ván đã thay đổi.", 409);
      if (room.status !== "lobby") return fail("Chỉ mời người chơi ra khi đang ở sảnh.", 409);
      if (typeof body.seat !== "number" || !Number.isInteger(body.seat) || body.seat < 1 || body.seat > room.seatCount)
        return fail("Ghế không hợp lệ.");
      if (!Object.hasOwn(room.seats, String(body.seat))) return { _readOnly: true };
      delete room.seats[String(body.seat)];
      bumpRoster(room);
      return { _notify: true };
    case "updateDeck": {
      const deck = roomDeck(room);
      if (room.status !== "lobby" || body.gameNo !== room.gameNo || body.deckRevision !== deck.deckRevision) {
        return fail("Bản nháp bộ bài vừa thay đổi. Hãy tải lại để xem bản mới nhất.", 409);
      }
      if (JSON.stringify(body).length > 4096) return fail("Bộ bài không hợp lệ.", 413);
      const config = readMatchConfig(body.config);
      if (!config) return fail("Bộ bài không hợp lệ.");
      if (!deck.migratedGuided && JSON.stringify(config) === JSON.stringify(deck.config)) return { _readOnly: true, deck };
      room.deckDraft = config;
      room.deckRevision = deck.deckRevision + 1;
      return { deck: roomDeck(room), _notify: true };
    }
    case "reviewDeck":
    case "deal": {
      const dealing = body.action === "deal";
      if (dealing && room.status === "dealt" && body.gameNo === room.gameNo - 1 && room.dealReceipt && body.opId === room.dealReceipt) {
        if (body.deckRevision !== (room.deckRevision ?? 0) || body.rosterRevision !== (room.rosterRevision ?? 0)) return fail("Mã thao tác đã dùng cho một yêu cầu khác.", 409);
        return { _readOnly: true, idempotent: true, gameNo: room.gameNo, ...room.chronicle };
      }
      if (JSON.stringify(body).length > 4096) return fail("Bộ bài không hợp lệ.", 413);
      const { deckRevision, rosterRevision, config } = roomDeck(room);
      if (room.status !== "lobby" || body.gameNo !== room.gameNo || body.rosterRevision !== rosterRevision || body.deckRevision !== deckRevision) {
        return fail("Bộ bài hoặc danh sách ghế đã thay đổi. Hãy kiểm tra lại trước khi chia.", 409);
      }
      const current = readMatchConfig(config);
      if (!current) return fail("Bộ bài không hợp lệ.");
      const seats = eligibleSeats(room);
      const { issues } = validateDeck(current, seats.length);
      const errors = issues.filter((issue) => issue.severity === "error");
      if (errors.length) return fail(errors.map((issue) => issue.message).join(" "));
      const reference = createHmac("sha256", reviewSecret())
        .update(JSON.stringify(["deck-review-v1", room.code, room.gameNo, deckRevision, rosterRevision, current, issues.map((issue) => issue.code)]))
        .digest("hex");
      if (!dealing) {
        if (issues.some((issue) => issue.severity === "warning") && body.acknowledgeWarnings !== true) {
          return fail("Hãy xác nhận cảnh báo trước khi chia bài.", 409);
        }
        return { _readOnly: true, review: { reference, deckRevision, rosterRevision } };
      }
      if (body.opId !== reference) return fail("Hãy kiểm tra bộ bài trước khi chia.", 409);
      const doubleFace = current.ruleset === "single-role" ? undefined : {
        ruleset: current.ruleset,
        hands: dealDoubleFace(current.ruleset, seats.map(Number), current.composition, (pool) => shuffleRoles(pool, randomInt)),
      };
      const roles = doubleFace
        ? seats.map((seat) => doubleFaceAbilities(doubleFace.hands[seat])[0] ?? (doubleFaceFaction(doubleFace.hands[seat]) === "wolf" ? "wolf" : "villager"))
        : shuffleRoles(current.composition, randomInt);
      room.roles = Object.fromEntries(seats.map((seat, index) => [seat, roles[index]]));
      room.game = current.composition.cupid ? { ...newGame(), cupidFaction: true } : newGame();
      if (doubleFace) room.game.doubleFace = doubleFace;
      if (roles.includes("drunk")) {
        const candidates: RoleId[] = ["villager", "wolf", ...(["seer", "guard"] as const).filter((id) => !roles.includes(id))];
        room.game.ultimate = { reserve: candidates[randomInt(candidates.length)] };
      }
      room.gameNo++;
      room.chronicle = { gameId: randomUUID(), startedAt: Date.now() };
      room.gameRevision = 0;
      room.status = "dealt";
      room.lastSettings = current;
      room.dealReceipt = reference;
      delete room.deckDraft;
      delete room.rematchReceipt;
      delete room.rematchRevision;
      delete room.finished;
      delete room.dayDraft;
      delete room.dayReceipts;
      delete room.manualReceipts;
      room.story = { beats: [], partial: false };
      room.manualV2 = true;
      room.manualDraft = initManualNightDraft(room.game, room.roles, room.gameNo);
      room.publicState = toPublicGameState(room.game, room.gameNo, 0, null);
      room.lastOp = null;
      return { gameNo: room.gameNo, ...room.chronicle };
    }
    case "rematch":
    case "reset": {
      const rematch = body.action === "rematch";
      const receipt = typeof body.opId === "string" && /^[\w-]{1,128}$/.test(body.opId) ? body.opId : null;
      if (rematch && room.status === "lobby" && body.gameNo === room.gameNo && receipt && receipt === room.rematchReceipt) {
        if (body.gameRevision !== room.rematchRevision) return fail("Mã thao tác đã dùng cho một yêu cầu khác.", 409);
        return { _readOnly: true, idempotent: true };
      }
      if (room.status !== "dealt" || body.gameNo !== room.gameNo) return fail("Ván đã thay đổi. Hãy tải lại phòng.", 409);
      const finished = room.manualV2 && room.publicState?.gameNo === room.gameNo && room.publicState.status === "finished"
        && room.publicState.announcement?.kind === "win" && !room.game?.pendingHunter;
      if (rematch && (!receipt || !finished || body.gameRevision !== room.gameRevision)) return fail("Ván đã thay đổi. Hãy tải lại phòng.", 409);
      if (!rematch && finished) return fail("Chọn Chơi ván mới để quay về sảnh.", 409);
      room.status = "lobby";
      room.roles = null;
      room.game = null;
      if (rematch && receipt) { room.rematchReceipt = receipt; room.rematchRevision = Number(body.gameRevision); }
      delete room.guided;
      delete room.manualV2;
      delete room.manualDraft;
      delete room.dayDraft;
      delete room.dayReceipts;
      delete room.manualReceipts;
      delete room.story;
      delete room.finished;
      delete room.chronicle;
      delete room.dealReceipt;
      delete room.publicState;
      delete room.lastOp;
      return { _notify: true };
    }
    case "saveGame": {
      if (room.guided || room.manualV2) return fail("Ván này được điều khiển trên máy chủ.", 409);
      if (room.status !== "dealt" || body.gameNo !== room.gameNo || body.gameRevision !== room.gameRevision)
        return fail("Ván đã thay đổi trên máy chủ. Hãy tải lại trước khi sửa tiếp.", 409);
      const game = body.game;
      if (!object(game) || game.doubleFace !== undefined || !object(game.phase) || !["night", "day"].includes(String(game.phase.kind))
        || typeof game.phase.n !== "number" || !Number.isSafeInteger(game.phase.n) || game.phase.n < 1
        || !object(game.tonight) || !object(game.dead) || !Array.isArray(game.log)
        || !["converted", "revealed", "charmed"].every((key) => game[key] === undefined
          || (Array.isArray(game[key]) && game[key].every((seat: unknown) =>
            typeof seat === "number" && Object.hasOwn(room.roles ?? {}, String(seat)))))
        || !game.log.every((entry: unknown) => object(entry) && typeof entry.id === "string"
          && typeof entry.phase === "string" && typeof entry.text === "string" && typeof entry.ts === "number"))
        return fail("Dữ liệu ván không hợp lệ.");
      if (JSON.stringify(game).length > 200_000) return fail("Nhật ký quá dài.");
      room.game = normalize(game as unknown as GameState);
      room.gameRevision++;
      return { gameRevision: room.gameRevision };
    }
    case "manualConsole": {
      const draft = room.manualDraft;
      if (!room.manualV2 || room.status !== "dealt" || !room.game || !room.roles || !draft || body.gameNo !== room.gameNo) {
        return fail("Ván đã thay đổi trên máy chủ. Hãy tải lại.", 409);
      }
      const command = parseConsoleCommand(body.command);
      if (!command || typeof body.opId !== "string" || !/^[\w-]{1,128}$/.test(body.opId)) return fail("Dữ liệu hành động không hợp lệ.");
      const digest = createHmac("sha256", reviewSecret())
        .update(JSON.stringify([body.gameNo, body.gameRevision, body.draftRevision, command])).digest("hex");
      if (Object.hasOwn(room.manualReceipts ?? {}, body.opId)) {
        if (room.manualReceipts?.[body.opId] !== digest) return fail("Mã thao tác đã dùng cho một yêu cầu khác.", 409);
        return { _readOnly: true, draft, console: manualConsole(room.game, room.roles, draft) };
      }
      if (body.gameRevision !== room.gameRevision || body.draftRevision !== draft.revision) return fail("Bản nháp đã thay đổi. Hãy tải lại.", 409);
      const result = applyConsoleCommand(room.game, room.roles, draft, command);
      if (!result.draft?.console) return fail(result.error ?? "Không ghi nhận được hành động.");
      rememberManualReceipt(room, body.opId, digest);
      room.manualDraft = result.draft;
      return { draft: room.manualDraft, console: manualConsole(room.game, room.roles, room.manualDraft) };
    }
    case "manualRecordAction": {
      if (!room.manualV2 || room.status !== "dealt" || !room.game || !room.roles) return fail("Phòng không ở chế độ Quản trò V2.", 409);
      if (body.gameNo !== room.gameNo || body.gameRevision !== room.gameRevision) {
        return fail("Ván đã thay đổi trên máy chủ. Hãy tải lại.", 409);
      }
      if (!room.manualDraft || body.draftRevision !== room.manualDraft.revision) {
        return fail("Bản nháp đã thay đổi. Hãy tải lại.", 409);
      }
      if (room.manualDraft.console) return fail("Bản nháp đã thay đổi. Hãy tải lại.", 409);
      const input = body.input;
      if (!object(input) || typeof input.stepId !== "string" || (input.mode !== "record" && input.mode !== "skip")) {
        return fail("Dữ liệu hành động không hợp lệ.");
      }
      const res = recordManualAction(room.game, room.roles, room.manualDraft, input as unknown as ManualRecordInput);
      if (res.error || !res.draft) return fail(res.error ?? "Không ghi nhận được hành động.");
      room.manualDraft = res.draft;
      return { draft: room.manualDraft };
    }
    case "manualPreviewNight": {
      if (!room.manualV2 || room.status !== "dealt" || !room.game || !room.roles) return fail("Phòng không ở chế độ Quản trò V2.", 409);
      if (body.gameNo !== room.gameNo || body.gameRevision !== room.gameRevision) {
        return fail("Ván đã thay đổi trên máy chủ. Hãy tải lại.", 409);
      }
      if (!room.manualDraft || body.draftRevision !== room.manualDraft.revision) {
        return fail("Bản nháp đã thay đổi. Hãy tải lại.", 409);
      }
      if (typeof body.allowIncomplete === "boolean" && !room.manualDraft.console) {
        room.manualDraft = { ...room.manualDraft, console: { called: [], reviewNeeded: [], corrections: [], feedback: {} } };
      }
      const consoleIncomplete = room.manualDraft.console ? manualConsole(room.game, room.roles, room.manualDraft).incomplete : [];
      if (consoleIncomplete.length && body.allowIncomplete !== true) return fail("Hãy xác nhận các lượt đêm còn thiếu.", 409);
      const preview = previewManualNight(room.game, room.roles, room.manualDraft);
      room.manualDraft = { ...room.manualDraft, previewedRevision: room.manualDraft.revision };
      return { preview, draft: room.manualDraft };
    }
    case "manualPublishNight": {
      if (!room.manualV2 || room.status !== "dealt" || !room.game || !room.roles) return fail("Phòng không ở chế độ Quản trò V2.", 409);
      if (body.gameNo !== room.gameNo) return fail("Ván đã thay đổi.", 409);
      const opId = typeof body.opId === "string" ? body.opId : "";
      const digest = manualRequestDigest(body);
      if (opId && Object.hasOwn(room.manualReceipts ?? {}, opId) && room.manualReceipts?.[opId] !== digest) {
        return fail("Mã thao tác đã dùng cho một yêu cầu khác.", 409);
      }
      if (opId && room.lastOp?.id === opId && room.lastOp.action === "manualPublishNight") {
        return { _readOnly: true, idempotent: true, game: room.game, gameRevision: room.gameRevision, publicState: room.publicState ?? null };
      }
      if (body.gameRevision !== room.gameRevision || !room.manualDraft || body.draftRevision !== room.manualDraft.revision) {
        return fail("Bản nháp hoặc ván đấu đã thay đổi. Hãy xem trước lại.", 409);
      }
      if (room.manualDraft.previewedRevision !== room.manualDraft.revision) {
        return fail("Hãy xem trước kết quả trước khi công bố.", 409);
      }
      const seatNames = Object.fromEntries(Object.entries(room.seats).map(([id, s]) => [id, s.name]));
      const prevPubRev = room.publicState?.publicRevision ?? 0;
      const incomplete = room.manualDraft.console ? manualConsole(room.game, room.roles, room.manualDraft).incomplete.length : undefined;
      const res = commitManualNight(room.game, room.roles, room.manualDraft, seatNames, prevPubRev);
      if (res.error || !res.game || !res.publicState) return fail(res.error ?? "Không thể công bố trời sáng.");
      const evidence = room.chronicle ? [
        ...committedInvestigations(room.manualDraft),
        ...committedIdentityChanges(room.game, res.game, room.roles, "nightResolution"),
      ] : [];
      room.game = res.game;
      room.gameRevision++;
      room.story = recordStory(room.story, { kind: "night", n: room.manualDraft.night }, [...(res.facts ?? []), ...evidence], Boolean(incomplete ?? res.preview?.incompleteSteps.length));
      room.manualDraft = null;
      room.publicState = res.publicState;
      if (opId) room.lastOp = { id: opId, action: "manualPublishNight", gameRevision: room.gameRevision };
      if (opId) rememberManualReceipt(room, opId, digest);
      return { _notify: true, game: room.game, gameRevision: room.gameRevision, publicState: room.publicState, preview: res.preview };
    }
    case "manualSaveDay":
    case "manualPreviewDay":
    case "manualPublishDay":
    case "manualPreviewHunter":
    case "manualResolveHunter":
    case "manualPublishFinish":
      return manualDay(room, body);
    case "manualStartNight": {
      if (!room.manualV2 || room.status !== "dealt" || !room.game || !room.roles) return fail("Phòng không ở chế độ Quản trò V2.", 409);
      if (body.gameNo !== room.gameNo) return fail("Ván đã thay đổi.", 409);
      const opId = typeof body.opId === "string" ? body.opId : "";
      const digest = manualRequestDigest(body);
      if (opId && Object.hasOwn(room.manualReceipts ?? {}, opId) && room.manualReceipts?.[opId] !== digest) {
        return fail("Mã thao tác đã dùng cho một yêu cầu khác.", 409);
      }
      if (opId && room.lastOp?.id === opId && room.lastOp.action === "manualStartNight") {
        return { _readOnly: true, idempotent: true, game: room.game, gameRevision: room.gameRevision, draft: room.manualDraft ?? null, publicState: room.publicState ?? null };
      }
      if (body.gameRevision !== room.gameRevision) return fail("Ván đã thay đổi trên máy chủ.", 409);
      const prevPubRev = room.publicState?.publicRevision ?? 0;
      const res = startManualNextNight(room.game, room.roles, room.gameNo, prevPubRev);
      if (res.error || !res.game || !res.draft || !res.publicState) return fail(res.error ?? "Không thể sang đêm tiếp theo.");
      if (room.chronicle) {
        const changes = committedIdentityChanges(room.game, res.game, room.roles, "nightStart");
        if (changes.length) room.story = recordStory(room.story, res.game.phase, changes);
      }
      room.game = res.game;
      room.gameRevision++;
      room.manualDraft = res.draft;
      room.publicState = res.publicState;
      if (opId) room.lastOp = { id: opId, action: "manualStartNight", gameRevision: room.gameRevision };
      if (opId) rememberManualReceipt(room, opId, digest);
      return { _notify: true, game: room.game, gameRevision: room.gameRevision, draft: room.manualDraft, publicState: room.publicState };
    }
    case "manualPreviewOverride":
    case "manualOverride": {
      if (!room.manualV2 || room.status !== "dealt" || !room.game || !room.roles) return fail("Phòng không ở chế độ Quản trò V2.", 409);
      if (body.gameNo !== room.gameNo) return fail("Ván đã thay đổi.", 409);
      const opId = typeof body.opId === "string" ? body.opId : "";
      const previewing = body.action === "manualPreviewOverride";
      const digest = manualRequestDigest(body);
      if (!previewing && opId && Object.hasOwn(room.manualReceipts ?? {}, opId) && room.manualReceipts?.[opId] !== digest) {
        return fail("Mã thao tác đã dùng cho một yêu cầu khác.", 409);
      }
      if (!previewing && opId && room.lastOp?.id === opId && room.lastOp.action === "manualOverride") {
        return { idempotent: true, game: room.game, gameRevision: room.gameRevision, publicState: room.publicState ?? null, draft: room.manualDraft ?? null };
      }
      if (body.gameRevision !== room.gameRevision) return fail("Ván đã thay đổi trên máy chủ.", 409);
      if (!object(body.override) || typeof body.override.kind !== "string" || typeof body.override.reason !== "string") {
        return fail("Dữ liệu điều chỉnh không hợp lệ.");
      }
      const { kind } = body.override;
      if (!["note", "kill", "revive", "setLovers"].includes(kind as string)) return fail("Dữ liệu điều chỉnh không hợp lệ.");
      if (kind !== "note" && (room.game.winner || room.game.pendingHunter || room.game.phase.kind === "day")) {
        return fail("Không thể điều chỉnh trạng thái ở bước này.", 409);
      }
      const reference = createHmac("sha256", reviewSecret()).update(JSON.stringify([
        "override", room.code, room.gameNo, room.gameRevision, room.manualDraft?.revision, body.override,
      ])).digest("hex");
      if (!previewing && (body.reference !== undefined || room.manualDraft?.console) && body.reference !== reference) {
        return fail("Cần xem trước kết quả mới nhất trước khi công bố.", 409);
      }
      const seatNames = Object.fromEntries(Object.entries(room.seats).map(([id, s]) => [id, s.name]));
      const prevPubRev = room.publicState?.publicRevision ?? 0;
      const res = applyManualOverride(room.game, room.roles, body.override as unknown as ManualOverrideInput, seatNames, room.gameNo, prevPubRev);
      if (res.error || !res.game) return fail(res.error ?? "Không thể điều chỉnh.");
      if (previewing) return { _readOnly: true, review: {
        reference,
        deaths: Object.keys(res.game.dead).filter((seat) => !Object.hasOwn(room.game!.dead, seat)).map(Number),
        revived: Object.keys(room.game.dead).filter((seat) => !Object.hasOwn(res.game!.dead, seat)).map(Number),
        pendingHunter: res.game.pendingHunterSeats ?? [],
        winner: res.game.winner,
      } };
      if (kind !== "note" && room.manualDraft && kind !== "setLovers") {
        const draft = room.manualDraft;
        room.manualDraft = { ...draft, revision: draft.revision + 1, previewedRevision: null };
        if (draft.console) {
          const before = manualConsole(room.game, room.roles, draft).steps;
          const after = manualConsole(res.game, room.roles, draft).steps;
          const changes = before.filter((step) => {
            const remaining = after.find((item) => item.id === step.id);
            return step.called && (remaining?.eligibility !== step.eligibility || step.feedback?.targets.some((seat) => res.game!.dead[seat] !== room.game!.dead[seat]));
          }).map((step) => step.instance);
          room.manualDraft.console = { ...draft.console,
            called: draft.console.called.filter((key) => !changes.includes(key)),
            reviewNeeded: [...new Set([...draft.console.reviewNeeded, ...changes])],
          };
        }
      }
      if (kind === "setLovers" && room.game.cupidFaction && room.manualDraft) {
        const draft = room.manualDraft;
        const key = `${draft.gameNo}:night:${draft.night}:cupid`;
        const current = draft.console;
        room.manualDraft = {
          ...draft,
          lovers: res.game.lovers,
          revision: draft.revision + 1,
          previewedRevision: null,
          stepStatus: Object.hasOwn(draft.stepStatus, "cupid")
            ? { ...draft.stepStatus, cupid: res.game.lovers ? "recorded" : "skipped" }
            : draft.stepStatus,
          ...(current?.called.includes(key) && { console: { ...current,
            called: current.called.filter((call) => call !== key),
            reviewNeeded: [...new Set([...current.reviewNeeded, key])],
            corrections: [...current.corrections, { instance: key, revision: draft.revision + 1, previous: current.feedback[key] ?? null, reason: String(body.override.reason).trim().slice(0, 200) }],
          } }),
        };
      }
      if (kind !== "note") {
        const changes: StoryFact[] = kind === "setLovers" ? [{ kind: "lovers", seats: res.game.lovers }]
          : kind === "revive" && typeof body.override.seat === "number" ? [{ kind: "revive", seat: body.override.seat }]
            : Object.keys(res.game.dead).filter((seat) => !Object.hasOwn(room.game!.dead, seat)).map((seat) => deathFact(Number(seat), res.game!.dead[seat]));
        if (room.chronicle) changes.push(...committedIdentityChanges(room.game, res.game, room.roles, "override"));
        room.story = recordStory(room.story, room.game.phase, changes);
      }
      room.game = res.game;
      room.gameRevision++;
      if (res.publicState) room.publicState = res.publicState;
      if (opId) room.lastOp = { id: opId, action: "manualOverride", gameRevision: room.gameRevision };
      if (opId) rememberManualReceipt(room, opId, digest);
      return { _notify: Boolean(res.publicState), game: room.game, gameRevision: room.gameRevision, publicState: room.publicState ?? null, draft: room.manualDraft ?? null };
    }
    default:
      return fail("Hành động không hợp lệ.");
  }
}

// Runs before the host-only branch: the credential in the body, not the x-token, is what authorises it.
function claimHost(room: Room, body: Record<string, unknown>, token: string) {
  const transferring = body.action === "claimHostTransfer";
  const code = normalizeCode(transferring ? body.transferCode : body.recoveryCode);
  const nextCode = normalizeCode(body.nextRecoveryCode);
  const next = body.nextHostToken;
  if (!code || !nextCode || !isHostToken(next) || !isOpId(body.opId)) return fail("Yêu cầu không hợp lệ.");
  const id = room.roomInstanceId;
  // A lost response: the claim already committed if the stored credentials are exactly the ones this request asked for.
  if (isHost(room, next) && matchesVerifier(room.recovery, "recovery", id, nextCode)) return { _readOnly: true, idempotent: true, hostEpoch: room.hostEpoch ?? 0 };
  const valid = transferring
    ? Boolean(room.transfer && room.transfer.expiresAt > Date.now()) && matchesVerifier(room.transfer, "transfer", id, code)
    : matchesVerifier(room.recovery, "recovery", id, code);
  if (!valid || !id || isHost(room, next) || nextCode === code) return fail(DENIED, 403);
  if (Object.values(room.seats).some((seat) => seat.token === next)) return fail(DENIED, 403);
  if (transferring && room.status === "dealt" && token && Object.values(room.seats).some((seat) => seat.token === token)) {
    return fail("Thiết bị này đang giữ một ghế trong ván. Hãy nhận quyền trên thiết bị khác.", 409);
  }
  const recovery = makeVerifier("recovery", id, nextCode);
  if (!recovery) return fail(NO_RECOVERY, 503);
  room.hostToken = next;
  room.recovery = recovery;
  room.hostEpoch = (room.hostEpoch ?? 0) + 1;
  delete room.transfer;
  return { _notify: true, hostEpoch: room.hostEpoch };
}

function removeDevice(room: Room, token: string) {
  const owned = Object.entries(room.seats).filter(([, seat]) => seat.token === token);
  for (const [id] of owned) delete room.seats[id];
  return owned.length > 0;
}

function rememberManualReceipt(room: Room, id: string, digest: string) {
  room.manualReceipts = Object.fromEntries([...Object.entries(room.manualReceipts ?? {}), [id, digest]].slice(-96));
}

function manualRequestDigest(body: Record<string, unknown>) {
  return createHmac("sha256", reviewSecret()).update(JSON.stringify(body, (_key, value) => object(value)
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]])) : value)).digest("hex");
}

function publishedRecap(room: Room, names?: Record<string, string>): PublishedChronicleV1 | LegacyPublication | undefined {
  const { game, roles, publicState, finished, chronicle } = room;
  if (!room.manualV2 || room.status !== "dealt" || !game || !roles || game.pendingHunter || publicState?.gameNo !== room.gameNo ||
    publicState.status !== "finished" || publicState.announcement?.kind !== "win") return undefined;
  const { publicRevision, announcement: { winner } } = publicState;
  if (finished?.gameNo === room.gameNo && finished.publicRevision === publicRevision && finished.winner?.label === winner) {
    if (isPublishedChronicle(finished) && chronicle?.gameId === finished.gameId && finished.startedAt ===
      (Number.isSafeInteger(chronicle.startedAt) && chronicle.startedAt > 0 ? chronicle.startedAt : null)) return finished;
    if (isLegacyRecap(finished)) return asLegacyPublication(finished);
  }
  const publishedAt = game.log.findLast((event) => event.kind === "win")?.ts;
  const seatNames = names ?? Object.fromEntries(Object.entries(room.seats).map(([seat, entry]) => [seat, entry.name]));
  return asLegacyPublication(buildRecap(game, roles, seatNames, undefined, winner, { gameNo: room.gameNo, publicRevision, publishedAt }, true));
}

function manualDay(room: Room, body: Record<string, unknown>) {
  const { game, roles } = room;
  if (!room.manualV2 || room.status !== "dealt" || !game || !roles) return fail("Phòng không ở chế độ Quản trò V2.", 409);
  if (body.gameNo !== room.gameNo) return fail("Ván đã thay đổi.", 409);
  const state = () => ({
    game: room.game,
    gameRevision: room.gameRevision,
    dayDraft: room.dayDraft ?? null,
    publicState: room.publicState ?? null,
    finished: room.finished ? publishedRecap(room) : undefined,
  });
  const action = body.action;
  const publishing = action === "manualPublishDay" || action === "manualResolveHunter" || action === "manualPublishFinish";
  const receipt = typeof body.opId === "string" ? `${action}:${body.opId}` : null;
  const opId = typeof body.opId === "string" ? body.opId : "";
  const digest = manualRequestDigest(body);
  if (publishing && opId && Object.hasOwn(room.manualReceipts ?? {}, opId) && room.manualReceipts?.[opId] !== digest) {
    return fail("Mã thao tác đã dùng cho một yêu cầu khác.", 409);
  }
  if (publishing && receipt && room.dayReceipts?.includes(receipt)) {
    return { _readOnly: true, idempotent: true, ...state() };
  }
  if (body.gameRevision !== room.gameRevision) return fail("Ván đã thay đổi trên máy chủ.", 409);
  const previous = room.publicState?.publicRevision ?? 0;

  if (action === "manualPublishFinish") {
    const winner = confirmedWinner(game, roles);
    if (!winner || room.publicState?.status === "finished" || !receipt || !/^[\w-]{1,128}$/.test(String(body.opId))) {
      return fail("Chưa thể công bố kết thúc ván.", 409);
    }
    const names = Object.fromEntries(Object.entries(room.seats).map(([id, seat]) => [id, seat.name]));
    room.finished = freezeChronicle(buildRecap(game, roles, names, room.story, winner, {
      gameNo: room.gameNo, publicRevision: previous + 1, publishedAt: Date.now(),
    }), room.chronicle);
    room.game = addLog(game, winner, "win");
    room.gameRevision++;
    room.publicState = toPublicGameState(game, room.gameNo, previous + 1, { kind: "win", winner });
    room.dayReceipts = [...(room.dayReceipts ?? []), receipt].slice(-96);
    rememberManualReceipt(room, opId, digest);
    return { _notify: true, ...state() };
  }

  const hunter = action === "manualPreviewHunter" || action === "manualResolveHunter";
  let seat: number | null;
  let draftRevision: number | null = null;
  let tallyNote: string | null = null;
  let sacrifice = false;
  let scapegoatVoters: number[] | undefined;
  let tally: Extract<StoryFact, { kind: "vote" }>["tally"];
  if (hunter) {
    if (!game.pendingHunter || (body.seat !== null && (typeof body.seat !== "number" || !Number.isInteger(body.seat)))) {
      return fail("Ghế Thợ săn chọn không hợp lệ.", 409);
    }
    seat = body.seat;
  } else {
    if (game.phase.kind !== "day" || game.dayVoteDone || game.pendingHunter || game.winner) {
      return fail("Không thể ghi nhận biểu quyết ban ngày lúc này.", 409);
    }
    const draft = room.dayDraft?.day === game.phase.n ? room.dayDraft : undefined;
    draftRevision = draft?.revision ?? 0;
    if (body.draftRevision !== draftRevision) return fail("Bản nháp biểu quyết vừa thay đổi. Hãy xem lại.", 409);
    if (action === "manualSaveDay") {
      const decision = parseDayDecision(game, roles, body.decision);
      if (!decision) return fail("Kiểm tra ghế, số phiếu nguyên và tổng phiếu trước khi lưu.");
      room.dayDraft = { day: game.phase.n, revision: draftRevision + 1, decision };
      return { draft: room.dayDraft };
    }
    if (!draft) return fail("Cần lưu quyết định trước khi xem trước.", 409);
    const current = parseDayDecision(game, roles, draft.decision);
    if (!current) return fail("Kiểm tra ghế, số phiếu nguyên và tổng phiếu trước khi lưu.", 409);
    const decision = resolveDayDecision(game, roles, current);
    if ("error" in decision) return fail(decision.error, 409);
    seat = decision.seat;
    scapegoatVoters = decision.scapegoatVoters;
    sacrifice = current.sacrifice === true;
    if (current.kind === "tally") {
      tally = { votes: current.votes, abstentions: current.abstentions };
      const totals = Object.entries(current.votes).map(([id, count]) => `${id}=${count}`).join(", ");
      tallyNote = `🗳️ Kiểm phiếu tại bàn: ${totals} · Phiếu trắng/vắng: ${current.abstentions ?? "chưa ghi"}`;
    }
  }

  const kind = hunter ? "hunter" : "day";
  const reference = createHmac("sha256", reviewSecret())
    .update(JSON.stringify(["manual-review", room.code, kind, room.gameNo, game.phase, room.gameRevision, draftRevision, seat, ...(sacrifice ? [true] : []), ...(scapegoatVoters ? [scapegoatVoters] : [])]))
    .digest("hex");
  if (publishing && (body.reference !== reference || body.opId !== reference)) {
    return fail("Cần xem trước kết quả mới nhất trước khi công bố.", 409);
  }
  const names = Object.fromEntries(Object.entries(room.seats).map(([id, s]) => [id, s.name]));
  const outcome = reviewDayAction(kind, game, roles, seat, names, room.gameNo, previous, publishing, sacrifice, scapegoatVoters);
  if (!outcome.game) return fail(outcome.error);
  if (!publishing) return { _readOnly: true, review: { ...outcome.review, reference, gameRevision: room.gameRevision, draftRevision } };
  const facts: StoryFact[] = [hunter ? { kind: "hunter", seat } : { kind: "vote", seat, ...(tally && { tally }),
    ...(room.chronicle && { voteIndex: game.ultimate?.firstVotePublished ? 2 : 1 }) }];
  facts.push(...outcome.facts);
  for (const target of outcome.review.revealed) {
    const role = roles[String(target)];
    if (role === "idiot" || role === "prince") facts.push({ kind: "immune", seat: target, role });
  }
  facts.push(...outcome.review.deaths.map((target) => deathFact(target, outcome.review.causes[String(target)])));
  if (room.chronicle) facts.push(...committedIdentityChanges(game, outcome.game, roles, hunter ? "hunter" : "dayResolution"));
  room.story = recordStory(room.story, game.phase, facts);
  room.game = tallyNote ? addLog(outcome.game, tallyNote, "note") : outcome.game;
  room.gameRevision++;
  if (!hunter) delete room.dayDraft;
  const changed = outcome.review.deaths.length > 0;
  if (changed) room.publicState = outcome.publicState;
  if (receipt) {
    room.dayReceipts = [...(room.dayReceipts ?? []), receipt].slice(-96);
    rememberManualReceipt(room, opId, digest);
  }
  return { _notify: changed, ...state() };
}
