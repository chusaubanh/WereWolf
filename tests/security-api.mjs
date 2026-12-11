import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { base, prepareDeck } from "./helpers.mjs";

async function call(method, token, body, query = "", headers = {}) {
  const response = await fetch(`${base}/api/room${query}`, {
    method,
    headers: { "content-type": "application/json", "x-token": token, ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, cache: response.headers.get("cache-control"), text, data: JSON.parse(text) };
}
// Realtime fields exist only with a managed backend, so they are not part of the key-set contract.
const keys = (value) => Object.keys(value).filter((key) => value[key] !== undefined && !/^realtime/.test(key)).sort();
const same = (value, expected) => assert.deepEqual(keys(value), [...expected].sort());
const ok = (result) => (assert.equal(result.status, 200, result.text), result.data);

const created = ok(await call("POST", "", { action: "create", seatCount: 8 }));
const { code, hostToken } = created;
assert.ok(/^[A-Za-z0-9_-]{43}$/.test(hostToken), "new host tokens are 256-bit base64url");
assert.match(created.recoveryCode, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{12}$/);
assert.deepEqual(Object.keys(created).sort(), ["code", "hostToken", "recoveryCode", "recoveryConfigured"]);
const send = (token, action, fields = {}) => call("POST", token, { action, code, ...fields });
const read = (token, game = true) => call("GET", token, undefined, `?code=${code}${game ? "&game=1" : ""}`);
const players = Array.from({ length: 7 }, (_, i) => ({ token: randomUUID(), seat: i + 1, name: `Người ${i + 1}` }));
for (const p of players) ok(await send(p.token, "seat", { seat: p.seat, name: p.name }));
const [a, b] = players;
const guest = randomUUID();
const everyToken = [hostToken, ...players.map((p) => p.token)];

const HOST_ROOM = ["code", "createdAt", "gameNo", "lobbyDeck", "roles", "seatCount", "status"];
const checkNoLeak = (result, label) => {
  assert.equal(result.cache, "no-store", `${label}: no-store`);
  for (const secret of ["hostToken", "manualReceipts", "dealReceipt", "verifier", "roomInstanceId", created.recoveryCode, ...everyToken.filter((t) => t !== hostToken || label !== "host")]) {
    assert.ok(!result.text.includes(secret), `${label}: leaked ${secret.slice(0, 8)}`);
  }
};

// (a) guest, (b) seated player in lobby, (d) host lobby
const guestLobby = await read(guest);
checkNoLeak(guestLobby, "guest");
same(guestLobby.data, ["as", "gameNo", "mySeat", "myName", "myRole", "seatCount", "seats", "status"]);
const playerLobby = await read(a.token);
checkNoLeak(playerLobby, "player lobby");
same(playerLobby.data, ["as", "gameNo", "lobbySettings", "mySeat", "myName", "myRole", "seatCount", "seats", "status"]);
const hostLobby = await read(hostToken, false);
checkNoLeak(hostLobby, "host");
same(hostLobby.data, ["as", "gameRevision", "hostEpoch", "manualV2", "publicState", "recovery", "room", "seats", "serverNow", "transfer"]);
assert.deepEqual(hostLobby.data.recovery, { configured: true });
assert.equal(hostLobby.data.hostEpoch, 0);
assert.equal(hostLobby.data.transfer, null);
same(hostLobby.data.room, HOST_ROOM);

// empty/invalid tokens are never host
assert.equal((await read("")).data.as, "player");
assert.equal((await send("", "config", { seatCount: 5 })).status, 403);
assert.equal((await read("x".repeat(129))).status, 400);
assert.equal((await read("bad token!")).status, 400);
assert.equal((await send("bad token!", "config", { seatCount: 5 })).data.error, "Mã thiết bị không hợp lệ.");

// guest and other players cannot mutate
assert.equal((await send(guest, "config", { seatCount: 5 })).status, 403);
assert.equal((await send(a.token, "deal", {})).status, 403);
assert.equal((await send(a.token, "kick", { seat: 2 })).status, 403);

// deal
const composition = { wolf: 2, seer: 1, guard: 1, witch: 1, villager: 2 };
const reviewed = await prepareDeck(async (action, fields) => ok(await send(hostToken, action, fields)), (await read(hostToken, false)).data.room, composition);
ok(await send(hostToken, "deal", reviewed));

const guestDealt = await read(guest);
checkNoLeak(guestDealt, "guest dealt");
assert.equal(guestDealt.data.myRole, null);
assert.equal(guestDealt.data.finished, undefined);
const playerA = await read(a.token);
const playerB = await read(b.token);
checkNoLeak(playerA, "player A dealt");
same(playerA.data, ["as", "gameNo", "mySeat", "myName", "myRole", "publicState", "seatCount", "seats", "status"]);
const hostDealt = await read(hostToken);
checkNoLeak(hostDealt, "host dealt");
same(hostDealt.data, ["as", "game", "gameRevision", "hostEpoch", "manualDraft", "manualV2", "nightConsole", "publicState", "recovery", "room", "seats", "serverNow", "transfer"]);
same(hostDealt.data.room, ["code", "createdAt", "gameNo", "lastSettings", "roles", "seatCount", "status"]);
const roleOfA = hostDealt.data.room.roles[String(a.seat)];
assert.equal(playerA.data.myRole, roleOfA);
assert.equal(playerB.data.myRole, hostDealt.data.room.roles[String(b.seat)]);
assert.ok(!playerA.text.includes(JSON.stringify(hostDealt.data.room.roles)), "player A cannot see the role table");
assert.ok(!hostDealt.text.includes(a.token), "host response has no seat token");

// body hygiene
assert.equal((await call("POST", "", { action: "create" }, "", { "content-type": "text/plain" })).status, 415);
assert.equal((await call("POST", "", "{not json")).status, 400);
const big = await call("POST", hostToken, { action: "config", code, pad: "x".repeat(40_000) });
assert.equal(big.status, 413);
assert.equal(big.data.error, "Yêu cầu quá lớn.");
assert.equal(big.cache, "no-store");
assert.ok(!big.text.includes("xxxx"), "errors never echo the body");
assert.equal((await call("POST", hostToken, { action: "config", code, pad: "x".repeat(300_000) })).status, 413);

console.log("PASS: API projection, host auth, token and body hygiene");
