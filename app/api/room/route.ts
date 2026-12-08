import { NextRequest, NextResponse } from "next/server";
import { randomInt, randomUUID } from "node:crypto";
import { kv } from "@/lib/store";
import { MAX_PLAYERS, ROLE_ORDER, shuffleRoles, validate, type Composition } from "@/lib/roles";
import { newGame, normalize, type GameState, type Roles } from "@/lib/game";
import { GUIDED_ROLES, guidedAnswer, guidedPublic, newGuided, nextGuided, tickGuided, type Guided } from "@/lib/guided";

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
  guided?: Guided;
}

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (message: string, status = 400) => json({ error: message }, status);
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
  try {
    const code = cleanCode(req.nextUrl.searchParams.get("code"));
    if (!code) return fail("Mã phòng gồm 4 ký tự.");
    const key = roomKey(code);
    const store = kv();
    let current: Room | undefined;
    for (let attempt = 0; attempt < MAX_PLAYERS; attempt++) {
      const raw = await store.read(key);
      if (raw === null) return fail("Không tìm thấy phòng. Kiểm tra lại mã.", 404);
      const candidate = await loadRoom(raw, key);
      if (!advanceClock(candidate, Date.now()) || await store.compareAndSet(key, raw, JSON.stringify(candidate), true)) {
        current = candidate;
        break;
      }
    }
    if (!current) return fail("Phòng vừa thay đổi. Vui lòng thử lại.", 409);
    const { seats, game, hostToken, gameRevision, guided, ...room } = current;
    const serverNow = Date.now();
    const token = req.headers.get("x-token") ?? "";
    const names = Object.fromEntries(Object.entries(seats).map(([id, seat]) => [id, seat.name]));
    const realtimeUrl = store.realtimeUrl?.(key);

    if (token === hostToken) {
      const withGame = req.nextUrl.searchParams.get("game") === "1";
      return json({ as: "host", room, seats: names, game: withGame ? game : undefined, gameRevision, guided: withGame ? guided : undefined, serverNow, realtimeUrl });
    }

    const mine = Object.entries(seats).find(([, seat]) => token && seat.token === token);
    const mySeat = mine ? Number(mine[0]) : null;
    return json({
      as: "player",
      status: room.status,
      seatCount: room.seatCount,
      gameNo: room.gameNo,
      seats: names,
      mySeat,
      myName: mine?.[1].name ?? null,
      realtimeUrl,
      guided: guided && game && room.roles ? guidedPublic(guided, game, room.roles, mySeat, names, serverNow) : undefined,
      myRole: room.status === "dealt" && mine ? game?.converted?.includes(Number(mine[0])) ? "wolf" : room.roles?.[mine[0]] ?? null : null,
    });
  } catch (error) {
    console.error(error);
    return fail("Không tải được phòng. Kiểm tra kết nối rồi thử lại.", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body: unknown = await req.json().catch(() => null);
    if (!object(body)) return fail("Yêu cầu không hợp lệ.");
    const token = req.headers.get("x-token") ?? "";
    const store = kv();
    if (body.action === "create") {
      const seatCount = body.seatCount ?? 10;
      if (!validSeatCount(seatCount)) return fail(`Số ghế phải từ 3 đến ${MAX_PLAYERS}.`);
      const hostToken = randomUUID();
      for (let i = 0; i < 20; i++) {
        const code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
        const room: Room = {
          code, hostToken, seatCount, status: "lobby", roles: null, gameNo: 0, createdAt: Date.now(),
          seats: {}, game: null, gameRevision: 0,
        };
        if (await store.compareAndSet(roomKey(code), null, JSON.stringify(room))) return json({ code, hostToken });
      }
      return fail("Không tạo được mã phòng, thử lại.", 503);
    }

    const code = cleanCode(body.code);
    if (!code) return fail("Mã phòng gồm 4 ký tự.");
    const key = roomKey(code);
    for (let attempt = 0; attempt < MAX_PLAYERS; attempt++) {
      const raw = await store.read(key);
      if (raw === null) return fail("Không tìm thấy phòng. Kiểm tra lại mã.", 404);
      const room = await loadRoom(raw, key);
      const now = Date.now();
      const clockAdvanced = advanceClock(room, now);
      const result = mutate(room, body, token, now);
      if (result instanceof NextResponse) return result;
      const notify = clockAdvanced || ["seat", "leave", "config", "deal", "reset", "guidedNext"].includes(String(body.action));
      if (await store.compareAndSet(key, raw, JSON.stringify(room), notify)) return json({ ok: true, ...result });
    }
    return fail("Phòng vừa thay đổi. Vui lòng thử lại.", 409);
  } catch (error) {
    console.error(error);
    return fail("Không lưu được thay đổi. Kiểm tra kết nối rồi thử lại.", 500);
  }
}

function validSeatCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 3 && value <= MAX_PLAYERS;
}

function advanceClock(room: Room, now: number) {
  if (!room.guided || !room.game || !room.roles || room.guided.deadline == null || room.guided.deadline > now) return false;
  room.game = tickGuided(room.guided, room.game, room.roles, now);
  return true;
}

function mutate(room: Room, body: Record<string, unknown>, token: string, now: number) {
  if (body.action === "guidedAnswer") {
    if (!room.guided || !room.game || !room.roles || body.gameNo !== room.gameNo) return fail("Ván đã thay đổi.", 409);
    const player = Object.entries(room.seats).find(([, seat]) => seat.token === token && token !== "");
    if (!player) return fail("Bạn chưa có ghế trong ván này.", 403);
    const error = guidedAnswer(room.guided, room.game, room.roles, Number(player[0]), body.turn, body.targets, body.save);
    return error ? fail(error, 409) : {};
  }

  if (body.action === "seat" || body.action === "leave") {
    if (!token || token.length > 128) return fail("Mã thiết bị không hợp lệ.");
    if (room.status !== "lobby") return fail("Ván đang diễn ra. Chờ quản trò mở lại sảnh.", 409);
    if (body.action === "seat") {
      const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ").slice(0, 24) : "";
      const seat = body.seat;
      if (!name) return fail("Hãy nhập tên.");
      if (typeof seat !== "number" || !Number.isInteger(seat) || seat < 1 || seat > room.seatCount) return fail("Ghế không hợp lệ.");
      const occupant = room.seats[String(seat)];
      if (occupant && occupant.token !== token) return fail("Ghế này vừa có người ngồi, chọn ghế khác.", 409);
      removeDevice(room, token);
      room.seats[String(seat)] = { token, name };
      return { seat };
    }
    removeDevice(room, token);
    return {};
  }

  if (token !== room.hostToken) return fail("Chỉ quản trò mới làm được việc này.", 403);
  switch (body.action) {
    case "config": {
      if (room.status !== "lobby") return fail("Chỉ đổi số ghế khi đang ở sảnh.", 409);
      const count = body.seatCount;
      if (!validSeatCount(count)) return fail(`Số ghế phải từ 3 đến ${MAX_PLAYERS}.`);
      if (Object.keys(room.seats).some((seat) => Number(seat) > count))
        return fail("Mời người ở ghế vượt giới hạn chuyển chỗ trước khi giảm số ghế.", 409);
      room.seatCount = count;
      return {};
    }
    case "kick":
      if (room.status !== "lobby") return fail("Chỉ mời người chơi ra khi đang ở sảnh.", 409);
      if (typeof body.seat !== "number" || !Number.isInteger(body.seat) || body.seat < 1 || body.seat > room.seatCount)
        return fail("Ghế không hợp lệ.");
      delete room.seats[String(body.seat)];
      return {};
    case "deal": {
      if (room.status !== "lobby" || (body.gameNo !== undefined && body.gameNo !== room.gameNo))
        return fail("Sảnh đã thay đổi hoặc ván đã chia vai.", 409);
      if (!object(body.composition)) return fail("Bộ bài không hợp lệ.");
      const comp: Composition = {};
      for (const id of ROLE_ORDER) {
        const count = body.composition[id] ?? 0;
        if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) return fail("Số lá của mỗi vai phải là số nguyên không âm.");
        if (count) comp[id] = count;
      }
      if (Object.keys(body.composition).some((id) => !ROLE_ORDER.includes(id as keyof Composition))) return fail("Bộ bài có vai không hợp lệ.");
      const seats = Object.keys(room.seats).sort((a, b) => Number(a) - Number(b));
      const { errors } = validate(comp, seats.length);
      if (errors.length) return fail(errors.join(" "));
      if (body.mode === "guided") {
        if (Object.keys(comp).some((id) => !GUIDED_ROLES.includes(id as keyof Composition)))
          return fail("Bộ vai này có vai cần quản trò nhập kết quả.");
        if (body.discussionMinutes !== 3 && body.discussionMinutes !== 5) return fail("Chọn 3 hoặc 5 phút thảo luận.");
        room.guided = newGuided(body.discussionMinutes);
      }
      const roles = shuffleRoles(comp, randomInt);
      room.roles = Object.fromEntries(seats.map((seat, index) => [seat, roles[index]]));
      room.game = newGame();
      room.gameNo++;
      room.gameRevision = 0;
      room.status = "dealt";
      return {};
    }
    case "reset":
      if (room.status !== "dealt" || body.gameNo !== room.gameNo) return fail("Ván đã thay đổi. Hãy tải lại phòng.", 409);
      room.status = "lobby";
      room.roles = null;
      room.game = null;
      delete room.guided;
      return {};
    case "guidedNext": {
      if (!room.guided || !room.game || !room.roles || body.gameNo !== room.gameNo || body.turn !== room.guided.turn)
        return fail("Lượt chơi vừa thay đổi.", 409);
      const next = nextGuided(room.guided, room.game, room.roles, now);
      if (!next) return fail("Hãy chờ đồng hồ kết thúc.", 409);
      room.game = next;
      return {};
    }
    case "saveGame": {
      if (room.guided) return fail("Ván này được điều khiển theo lượt trên máy chủ.", 409);
      if (room.status !== "dealt" || body.gameNo !== room.gameNo || body.gameRevision !== room.gameRevision)
        return fail("Ván đã thay đổi trên máy chủ. Hãy tải lại trước khi sửa tiếp.", 409);
      const game = body.game;
      if (!object(game) || !object(game.phase) || !["night", "day"].includes(String(game.phase.kind))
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
    default:
      return fail("Hành động không hợp lệ.");
  }
}

function removeDevice(room: Room, token: string) {
  for (const [id, seat] of Object.entries(room.seats)) if (seat.token === token) delete room.seats[id];
}
