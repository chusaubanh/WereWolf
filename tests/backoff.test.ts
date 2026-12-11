import assert from "node:assert/strict";
import { connectionOf, fullJitter, pollDelay } from "../lib/backoff.ts";

assert.equal(fullJitter(0, () => 0.999), 999);
assert.equal(fullJitter(3, () => 0.5), 4_000);
assert.equal(fullJitter(20, () => 0.999), 29_970, "Capped at 30 s");
assert.equal(fullJitter(5, () => 0), 250, "Floor");
assert.equal(pollDelay(2_500, 0), 2_500);
for (let failures = 1; failures < 12; failures++) {
  const low = pollDelay(2_500, failures, () => 0);
  const high = pollDelay(2_500, failures, () => 0.999);
  assert.ok(low >= 2_500 && high <= 4_000 && high >= low, `failures=${failures}`);
}
assert.ok(pollDelay(2_500, 3, () => 0.999) >= 3_900, "Backoff grows");
assert.ok(pollDelay(2_500, 9, () => 0.999) <= 4_000, "and stays under 4 s");
assert.equal(connectionOf("ok", false, false), "live");
assert.equal(connectionOf("ok", true, false), "polling");
assert.equal(connectionOf("ok", true, true), "live");
assert.equal(connectionOf("offline", true, true), "offline");
assert.equal(connectionOf("reconnecting", false, false), "reconnecting");
console.log("PASS: backoff and connection status");
