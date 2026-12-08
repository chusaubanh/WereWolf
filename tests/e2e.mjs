import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = (process.argv[2] ?? process.env.WEREWOLF_TEST_URL ?? "http://localhost:3000").replace(/\/+$/, "");
let ready = false;
for (let i = 0; i < 45 && !ready; i++) {
  try { await fetch(`${base}/api/room?code=TEST`, { signal: AbortSignal.timeout(5_000) }); ready = true; }
  catch { await new Promise((resolve) => setTimeout(resolve, 1000)); }
}
assert.ok(ready, `Server did not respond at ${base}`);

async function call(method, token, body, query = "") {
  const response = await fetch(`${base}/api/room${query}`, {
    method,
    headers: { "content-type": "application/json", "x-token": token },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, cache: response.headers.get("cache-control"), data: await response.json() };
}

async function fixture(seatCount = 8) {
  const result = await call("POST", "", { action: "create", seatCount });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  const { code, hostToken } = result.data;
  return {
    code, hostToken,
    send: (token, action, fields = {}) => call("POST", token, { action, code, ...fields }),
    read: (token) => call("GET", token, undefined, `?code=${code}&game=1`),
  };
}

assert.equal((await call("POST", "", null)).status, 400);
const { send, read, hostToken } = await fixture();
const players = Array.from({ length: 9 }, (_, i) => ({ token: randomUUID(), seat: i < 3 ? 1 : i - 1 }));
const seated = await Promise.all(players.map(({ token, seat }, i) => send(token, "seat", { seat, name: `Người ${i}` })));
assert.equal(seated.filter(({ status }) => status === 200).length, 7);
assert.equal(seated.filter(({ status }) => status === 409).length, 2);

const moving = players[8].token;
assert.ok((await Promise.all([
  send(moving, "seat", { seat: 8, name: "Đổi ghế" }),
  send(moving, "seat", { seat: 7, name: "Đổi tên" }),
])).some(({ status }) => status === 200));
const lobby = (await read(hostToken)).data;
assert.equal(Object.keys(lobby.seats).length, 7, "One device cannot occupy two seats");
assert.equal((await send(hostToken, "deal", { composition: { wolf: 1.5, villager: 6 } })).status, 400);
assert.equal((await send(hostToken, "deal", { composition: { wolf: 1, villager: 1 } })).status, 400);
assert.equal((await send(moving, "deal", { composition: {} })).status, 403);

const composition = { wolf: 2, seer: 1, guard: 1, witch: 1, villager: 2 };
const deals = await Promise.all([1, 2].map(() => send(hostToken, "deal", { composition, gameNo: 0 })));
assert.deepEqual(deals.map(({ status }) => status).sort(), [200, 409]);
const host = (await read(hostToken)).data;
assert.equal(host.room.gameNo, 1);
assert.equal(host.gameRevision, 0);
assert.ok(host.game);
assert.equal("hostToken" in host.room || "seats" in host.room || "game" in host.room, false);
for (const person of players) {
  const { data, cache } = await read(person.token);
  assert.equal(cache, "no-store");
  assert.equal(data.myRole, host.room.roles[String(data.mySeat)] ?? null);
  assert.equal("room" in data || "roles" in data || "game" in data || "hostToken" in data, false);
  assert.ok(Object.values(data.seats).every((name) => typeof name === "string"));
}
assert.equal((await send(randomUUID(), "seat", { seat: 8, name: "Muộn" })).status, 409);
assert.equal((await send(hostToken, "config", { seatCount: 10 })).status, 409);
assert.equal((await send(hostToken, "saveGame", { gameNo: 1, gameRevision: 0, game: null })).status, 400);
const game = { ...host.game, phase: { kind: "day", n: 1 }, dayVoteDone: true };
const saves = await Promise.all([1, 2].map(() => send(hostToken, "saveGame", { gameNo: 1, gameRevision: 0, game })));
assert.deepEqual(saves.map(({ status }) => status).sort(), [200, 409]);
assert.equal((await read(hostToken)).data.game.dayVoteDone, true);
assert.equal((await send(hostToken, "reset", { gameNo: 1 })).status, 200);
assert.equal((await read(moving)).data.myRole, null);
assert.equal((await send(hostToken, "deal", { composition, gameNo: 1 })).status, 200);
assert.equal((await send(hostToken, "saveGame", { gameNo: 1, gameRevision: 1, game })).status, 409);
assert.equal((await send(hostToken, "reset", { gameNo: 1 })).status, 409);
assert.equal((await read(hostToken)).data.game.phase.kind, "night");

const race = await fixture(8);
for (const [i, person] of players.slice(0, 5).entries()) {
  assert.equal((await race.send(person.token, "seat", { seat: i + 1, name: `Ghế ${i + 1}` })).status, 200);
}
const [deal, join] = await Promise.all([
  race.send(race.hostToken, "deal", { gameNo: 0, composition: { wolf: 1, villager: 4 } }),
  race.send(randomUUID(), "seat", { seat: 6, name: "Vào cùng lúc" }),
]);
assert.ok((deal.status === 200) !== (join.status === 200), "A concurrent arrival either joins before deal or gets locked out");
const afterRace = (await race.read(race.hostToken)).data;
if (afterRace.room.status === "dealt") assert.deepEqual(Object.keys(afterRace.seats), Object.keys(afterRace.room.roles));

console.log("PASS: room creation, seat contention, device uniqueness, private roles, atomic deal/reset, and stale saves");
