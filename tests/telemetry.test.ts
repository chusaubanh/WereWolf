import assert from "node:assert/strict";
import { recoveryLine, recoveryOutcome, roomApiLine } from "../lib/telemetry.ts";

const secrets = ["ABCD", "Nguyen Van A", "tok_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789", "RECO-VERY-CODE-1234", "198.51.100.7", "https://x.example/ws?ticket=abc.def"];

// A client-controlled "action" or bucket can never smuggle content into a line
for (const secret of secrets) {
  const lines = [
    roomApiLine({ method: "POST", action: secret, status: 200, ms: 12, cas: 0, limited: secret as never }),
    roomApiLine({ method: secret, action: { code: secret }, status: 200, ms: 12, cas: 0 }),
    recoveryLine(secret, 403, false),
  ];
  for (const line of lines) assert.ok(!line.includes(secret), `${secret} leaked into ${line}`);
}

assert.deepEqual(JSON.parse(roomApiLine({ method: "POST", action: "deal", status: 409, ms: 41.6, cas: 2, limited: "hostMutation" })),
  { evt: "room_api", method: "POST", action: "deal", status: 409, ms: 42, cas: 2, limited: "hostMutation" });
assert.deepEqual(JSON.parse(roomApiLine({ method: "GET", status: 200, ms: 3, cas: 0 })),
  { evt: "room_api", method: "GET", action: "read", status: 200, ms: 3, cas: 0 });
assert.equal(JSON.parse(roomApiLine({ method: "POST", action: "nope", status: 400, ms: 1, cas: 0 })).action, "other");
assert.deepEqual(Object.keys(JSON.parse(roomApiLine({ method: "GET", status: 200, ms: 1, cas: 0 }))), ["evt", "method", "action", "status", "ms", "cas"]);

assert.deepEqual([[200, false], [200, true], [403, false], [409, false], [429, false], [503, false]].map(([s, i]) => recoveryOutcome(s as number, i as boolean)),
  ["ok", "idempotent", "denied", "denied", "limited", "unavailable"]);
assert.deepEqual(JSON.parse(recoveryLine("claimHostTransfer", 200, true)), { evt: "recovery", kind: "transfer", outcome: "idempotent" });
assert.deepEqual(JSON.parse(recoveryLine("recoverHost", 429, false)), { evt: "recovery", kind: "recover", outcome: "limited" });
console.log("PASS telemetry tests: allowlisted fields, no request content, recovery outcomes");
