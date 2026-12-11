import assert from "node:assert/strict";
import { DEFAULT_LIMITS, MAX_LIMIT, checkLimit, clientIp, limiterKey, limitFor, memoryAdapter, type LimitAdapter } from "../lib/rate-limit.ts";

const dev = { NODE_ENV: "development" };
const prod = { NODE_ENV: "production", WEREWOLF_V2_SECRET: "test-secret" };

// Overrides, non-production multiplier and malformed overrides
assert.deepEqual(limitFor("create", prod), [10, 600]);
assert.deepEqual(limitFor("create", dev), [1000, 600]);
assert.deepEqual(limitFor("create", { ...dev, WEREWOLF_RATE_LIMITS: '{"create":[3,60]}' }), [3, 60]);
assert.deepEqual(limitFor("seat", { ...dev, WEREWOLF_RATE_LIMITS: '{"create":[3,60]}' }), [1200, 60]);
for (const bad of ["not json", '{"create":[0,60]}', '{"create":[1.5,60]}', '{"create":"x"}', '{"create":[1]}']) {
  assert.deepEqual(limitFor("create", { ...dev, WEREWOLF_RATE_LIMITS: bad }), [1000, 600], bad);
}

// Every computed limit fits the Worker's validation (limit <= 10000), including the non-production x100 defaults
for (const bucket of Object.keys(DEFAULT_LIMITS) as (keyof typeof DEFAULT_LIMITS)[]) {
  assert.ok(limitFor(bucket, dev)[0] <= MAX_LIMIT, `${bucket} dev limit within the Worker cap`);
  assert.ok(limitFor(bucket, prod)[0] <= MAX_LIMIT, `${bucket} prod limit within the Worker cap`);
}
assert.equal(limitFor("guestRead", dev)[0], MAX_LIMIT, "900 x 100 is clamped");
assert.equal(limitFor("create", { ...dev, WEREWOLF_RATE_LIMITS: '{"create":[99999,60]}' })[0], MAX_LIMIT, "overrides are clamped too");

// Memory adapter: fixed window, blocked requests keep counting, retryAfter
const memory = memoryAdapter();
const first = await memory.hit("window-a", 2, 60);
assert.equal(first.ok, true);
assert.equal((await memory.hit("window-a", 2, 60)).ok, true);
const third = await memory.hit("window-a", 2, 60);
assert.equal(third.ok, false);
assert.ok(third.retryAfter >= 1 && third.retryAfter <= 60);
assert.equal((await memory.hit("window-b", 2, 60)).ok, true, "keys are independent");
assert.equal((await memory.hit("window-c", 1, 1)).ok, true);
await new Promise((resolve) => setTimeout(resolve, 1100));
assert.equal((await memory.hit("window-c", 1, 1)).ok, true, "a new window starts after expiry");

// Identifiers never contain the raw input
const key = limiterKey("authRead", ["198.51.100.7", "device-token-123", "ABCD"], "secret");
assert.match(key, /^[0-9a-f]{64}$/);
for (const raw of ["198.51.100.7", "device-token-123", "ABCD", "authRead"]) assert.ok(!key.includes(raw));
assert.notEqual(key, limiterKey("authRead", ["198.51.100.7", "device-token-123", "ABCD"], "other-secret"));
assert.notEqual(key, limiterKey("seat", ["198.51.100.7", "device-token-123", "ABCD"], "secret"));

// Client IP: Vercel header, configured trusted header, otherwise a constant; spoofed XFF is ignored
const spoof = new Headers({ "x-forwarded-for": "6.6.6.6", "x-real-ip": "1.2.3.4", "cf-connecting-ip": "5.6.7.8" });
assert.equal(clientIp(spoof, {}), "local");
assert.equal(clientIp(spoof, { VERCEL: "1" }), "1.2.3.4");
assert.equal(clientIp(spoof, { WEREWOLF_TRUSTED_IP_HEADER: "cf-connecting-ip" }), "5.6.7.8");
assert.equal(clientIp(new Headers(), { WEREWOLF_TRUSTED_IP_HEADER: "cf-connecting-ip" }), "local");

// Failure policy with a fake adapter
const broken: LimitAdapter = { async hit() { throw new Error("backend down"); } };
const warnings: unknown[] = [];
const warn = console.warn;
console.warn = (...args: unknown[]) => warnings.push(args);
try {
  assert.deepEqual(await checkLimit("create", ["ip"], { adapter: broken, env: prod }), { ok: false, retryAfter: 0, unavailable: true });
  for (const bucket of ["recovery", "recoveryRoom", "recoveryIp"] as const) {
    assert.deepEqual(await checkLimit(bucket, ["x"], { adapter: broken, env: prod }), { ok: false, retryAfter: 0, unavailable: true }, `${bucket} fails closed`);
  }
  for (const bucket of ["lookupMiss", "guestRead", "seat", "seatRoom", "authRead", "hostMutation"] as const) {
    assert.deepEqual(await checkLimit(bucket, ["x"], { adapter: broken, env: prod }), { ok: true }, `${bucket} fails open`);
  }
  assert.deepEqual(await checkLimit("create", ["ip"], { env: prod }), { ok: false, retryAfter: 0, unavailable: true }, "production without a backend");
  assert.deepEqual(await checkLimit("seat", ["ip"], { env: prod }), { ok: true });
} finally {
  console.warn = warn;
}
assert.ok(warnings.length >= 10);
assert.ok(!JSON.stringify(warnings).includes("ip\""), "warnings carry only bucket and reason");
const counted: string[] = [];
const spy: LimitAdapter = { async hit(id, limit, windowSec) { counted.push(`${id.length}:${limit}:${windowSec}`); return { ok: false, retryAfter: 7 }; } };
assert.deepEqual(await checkLimit("seat", ["t"], { adapter: spy, env: { ...prod, WEREWOLF_RATE_LIMITS: '{"seat":[4,60]}' } }), { ok: false, retryAfter: 7 });
assert.deepEqual(counted, ["64:4:60"]);

console.log("PASS rate limit tests: windows, overrides, hashed keys, trusted IP and failure policy");
