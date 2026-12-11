// Needs a server started with:
//   WEREWOLF_RATE_LIMITS='{"create":[3,60],"lookupMiss":[5,60],"seat":[4,60],"recovery":[3,60]}'
// and a fresh limiter window (restart it, or wait 60 s, between runs).
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { base } from "./helpers.mjs";
import { translateEnglish } from "../lib/translate.ts";
import { generateCode, generateToken } from "../lib/recovery-code.ts";

async function call(method, token, body, query = "", headers = {}) {
  const response = await fetch(`${base}/api/room${query}`, {
    method,
    headers: { "content-type": "application/json", "x-token": token, ...headers },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, headers: response.headers, data: await response.json() };
}
const spoofed = () => ({ "x-forwarded-for": `10.${Math.floor(Math.random() * 250)}.1.1` });
const expectLimited = (result, label) => {
  assert.equal(result.status, 429, `${label}: ${JSON.stringify(result.data)}`);
  assert.equal(result.headers.get("cache-control"), "no-store");
  assert.ok(Number(result.headers.get("retry-after")) >= 1, "Retry-After header");
  assert.match(result.data.error, /^Bạn thao tác quá nhanh\. Thử lại sau \d+ giây\.$/);
  assert.equal(result.data.retryAfter, Number(result.headers.get("retry-after")));
  assert.match(translateEnglish(result.data.error), /^You're going too fast\. Try again in \d+ seconds\.$/);
};

// create: 3 per window, spoofed forwarding headers do not reset it
const lobby = await call("POST", "", { action: "create", seatCount: 20 });
assert.equal(lobby.status, 200, JSON.stringify(lobby.data));
const { code, hostToken } = lobby.data;
assert.equal((await call("POST", "", { action: "create" })).status, 200);
assert.equal((await call("POST", "", { action: "create" })).status, 200);
expectLimited(await call("POST", "", { action: "create" }), "create");
expectLimited(await call("POST", "", { action: "create" }, "", spoofed()), "create with spoofed x-forwarded-for");

// 20 devices behind one IP seat and poll a lobby without ever being limited
const devices = Array.from({ length: 20 }, () => randomUUID());
const seated = await Promise.all(devices.map((token, i) => call("POST", token, { action: "seat", code, seat: i + 1, name: `Người ${i + 1}` })));
assert.ok(seated.every(({ status }) => status === 200), JSON.stringify(seated.filter(({ status }) => status !== 200).map(({ data }) => data)));
for (let round = 0; round < 6; round++) {
  const reads = await Promise.all([
    ...devices.map((token) => call("GET", token, undefined, `?code=${code}`)),
    ...Array.from({ length: 5 }, () => call("GET", randomUUID(), undefined, `?code=${code}`)),
    call("GET", hostToken, undefined, `?code=${code}&game=1`),
  ]);
  assert.ok(reads.every(({ status }) => status === 200), `round ${round}: ${reads.map(({ status }) => status).join(",")}`);
}

// seat: 4 per device per window
const [token] = devices;
for (let i = 0; i < 3; i++) assert.equal((await call("POST", token, { action: "seat", code, seat: 1, name: "Người 1" })).status, 200);
expectLimited(await call("POST", token, { action: "seat", code, seat: 1, name: "Người 1" }), "seat");
assert.equal((await call("POST", randomUUID(), { action: "leave", code })).status, 200, "other devices are unaffected");

// lookupMiss (5 per window) is shared by GET misses, POST to missing rooms and non-host host actions
for (let i = 0; i < 2; i++) assert.equal((await call("GET", "", undefined, `?code=ZZZ${i}`)).status, 404);
for (let i = 0; i < 2; i++) assert.equal((await call("POST", "", { action: "config", code: `ZZY${i}`, seatCount: 5 })).status, 404);
assert.equal((await call("POST", randomUUID(), { action: "config", code, seatCount: 5 })).status, 403);
expectLimited(await call("POST", "", { action: "config", code: "ZZY9", seatCount: 5 }), "POST to a missing room");
expectLimited(await call("POST", randomUUID(), { action: "config", code, seatCount: 5 }, "", spoofed()), "non-host host action");
expectLimited(await call("GET", "", undefined, "?code=ZZZ9", spoofed()), "lookup miss with spoofed x-forwarded-for");
assert.equal((await call("GET", devices[0], undefined, `?code=${code}`)).status, 200, "live rooms still load");
assert.equal((await call("POST", hostToken, { action: "config", code, seatCount: 20 })).status, 200, "the host is unaffected");

// recovery (3 per window per room+IP) counts failed attempts, ignores spoofed headers and never touches the enumeration bucket
const claim = (target = code, headers = {}) => call("POST", randomUUID(), { action: "recoverHost", code: target, recoveryCode: generateCode(),
  nextHostToken: generateToken(), nextRecoveryCode: generateCode(), opId: randomUUID() }, "", headers);
for (let i = 0; i < 3; i++) assert.equal((await claim()).status, 403);
expectLimited(await claim(), "recovery");
expectLimited(await claim(code, spoofed()), "recovery with spoofed x-forwarded-for");
assert.equal((await claim("ZZY8")).status, 403, "another room is counted separately and a missing room is not a lookup miss");
assert.equal((await call("POST", hostToken, { action: "config", code, seatCount: 20 })).status, 200, "the host is unaffected by recovery limits");

console.log("PASS: create, seat, lookup and POST enumeration limits, Retry-After, no-store, EN message, spoofed headers, 20-device lobby");
