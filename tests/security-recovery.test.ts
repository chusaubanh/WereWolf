import assert from "node:assert/strict";
import { CODE_ALPHABET, CODE_LENGTH, formatCode, generateCode, generateToken, isHostToken, isOpId, normalizeCode } from "../lib/recovery-code.ts";
import { makeVerifier, matchesVerifier, recoveryKeys } from "../lib/recovery.ts";

// Alphabet: 31 symbols, none of the confusable 0 O 1 I L
assert.equal(CODE_ALPHABET.length, 31);
assert.ok(!/[01OIL]/.test(CODE_ALPHABET));
assert.equal(CODE_LENGTH, 12);

// Generation: length, alphabet, display format, uniqueness smoke
const seen = new Set<string>();
for (let i = 0; i < 500; i++) {
  const code = generateCode();
  assert.match(code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{12}$/);
  assert.match(formatCode(code), /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(normalizeCode(formatCode(code)), code);
  seen.add(code);
}
assert.equal(seen.size, 500);

// No modulo bias: bytes at or above 248 are rejected, so 255 can never produce a symbol, and every symbol is reachable
const rejected = Uint8Array.from({ length: 24 }, () => 255);
let calls = 0;
const code = generateCode((bytes) => {
  calls++;
  return calls === 1 ? rejected : bytes.map((_, i) => i % 31);
});
assert.equal(calls, 2, "a batch of rejected bytes is discarded and re-drawn");
assert.equal(code, CODE_ALPHABET.slice(0, 12));
assert.equal(generateCode((bytes) => bytes.map((_, i) => 248 + (i % 8) === 255 ? 30 : i % 248)).length, 12);
const counts = new Map<string, number>();
for (let i = 0; i < 4000; i++) for (const char of generateCode()) counts.set(char, (counts.get(char) ?? 0) + 1);
assert.equal(counts.size, 31);
const expected = (4000 * 12) / 31;
for (const n of counts.values()) assert.ok(n > expected * 0.8 && n < expected * 1.2, `roughly uniform: ${n}`);

// Normalization is strict
assert.equal(normalizeCode("abcd efgh-jkmn"), "ABCDEFGHJKMN");
assert.equal(normalizeCode("  ABCD-EFGH-JKMN  "), "ABCDEFGHJKMN");
for (const bad of ["ABCD-EFGH-JKM", "ABCD-EFGH-JKMNP", "ABCD-EFGH-JKM0", "ABCD-EFGH-JKMO", "ABCD-EFGH-JKM1", "ABCD-EFGH-JKMI", "ABCD-EFGH-JKML",
  "ABCD-EFGH-JKM!", "", "ÁBCD-EFGH-JKMN", null, undefined, 123456789012, ["ABCDEFGHJKMN"]]) {
  assert.equal(normalizeCode(bad), null, String(bad));
}

// Host tokens: exactly 43 base64url characters
for (let i = 0; i < 100; i++) assert.ok(isHostToken(generateToken()));
assert.notEqual(generateToken(), generateToken());
for (const bad of ["", "a".repeat(42), "a".repeat(44), "a".repeat(42) + "+", "a".repeat(42) + "=", " ".repeat(43), 5, null, undefined]) assert.equal(isHostToken(bad), false);
assert.ok(isOpId("abc-123_X") && !isOpId("") && !isOpId("x".repeat(129)) && !isOpId("a b"));

// Verifiers: purpose, instance and code all separate; wrong shapes never match
const env = { NODE_ENV: "development" };
const [a, instance, other] = ["ABCDEFGHJKMN", "instance-one", "instance-two"];
const recovery = makeVerifier("recovery", instance, a, env)!;
assert.match(recovery.verifier, /^[0-9a-f]{64}$/);
assert.ok(!recovery.verifier.includes(a), "no plaintext");
assert.equal(matchesVerifier(recovery, "recovery", instance, a, env), true);
assert.equal(matchesVerifier(recovery, "transfer", instance, a, env), false, "cross-purpose");
assert.equal(matchesVerifier(recovery, "recovery", other, a, env), false, "another room instance");
assert.equal(matchesVerifier(recovery, "recovery", instance, "ABCDEFGHJKMP", env), false);
assert.equal(matchesVerifier(undefined, "recovery", instance, a, env), false);
assert.equal(matchesVerifier(recovery, "recovery", undefined, a, env), false);
assert.equal(matchesVerifier({ verifier: "short" }, "recovery", instance, a, env), false);
assert.notEqual(makeVerifier("transfer", instance, a, env)!.verifier, recovery.verifier);
assert.notEqual(makeVerifier("recovery", other, a, env)!.verifier, recovery.verifier);

// Key rotation: version 2 still verifies version 1 verifiers through the previous key, and issues version 2
const k1 = "k".repeat(40), k2 = "j".repeat(40);
const v1 = makeVerifier("recovery", instance, a, { NODE_ENV: "production", WEREWOLF_RECOVERY_KEY: k1 })!;
assert.equal(v1.v, 1);
const rotated = { NODE_ENV: "production", WEREWOLF_RECOVERY_KEY: k2, WEREWOLF_RECOVERY_KEY_VERSION: "2", WEREWOLF_RECOVERY_KEY_PREVIOUS: k1 };
assert.equal(matchesVerifier(v1, "recovery", instance, a, rotated), true, "verifies under the previous key");
assert.equal(makeVerifier("recovery", instance, a, rotated)!.v, 2);
assert.equal(matchesVerifier(v1, "recovery", instance, a, { ...rotated, WEREWOLF_RECOVERY_KEY_PREVIOUS: undefined }), false, "previous key removed");
assert.equal(matchesVerifier(v1, "recovery", instance, a, { ...rotated, WEREWOLF_RECOVERY_KEY_VERSION: "3" }), false, "two versions back is gone");
assert.equal(matchesVerifier({ ...v1, v: 5 }, "recovery", instance, a, rotated), false, "unknown key version");

// Fail closed: production without a usable key has no verifier and never a random fallback
for (const missing of [{}, { WEREWOLF_RECOVERY_KEY: "short" }, { WEREWOLF_RECOVERY_KEY: k1, WEREWOLF_RECOVERY_KEY_VERSION: "0" }, { WEREWOLF_RECOVERY_KEY: k1, WEREWOLF_RECOVERY_KEY_VERSION: "x" }]) {
  const production = { NODE_ENV: "production", ...missing };
  assert.equal(recoveryKeys(production), null, JSON.stringify(missing));
  assert.equal(makeVerifier("recovery", instance, a, production), null);
  assert.equal(matchesVerifier(v1, "recovery", instance, a, production), false);
}
assert.ok(recoveryKeys({ NODE_ENV: "test" }), "dev and test use the fixed development key");
assert.deepEqual(makeVerifier("recovery", instance, a, env), makeVerifier("recovery", instance, a, { NODE_ENV: "test" }), "stable, not per process");

console.log("PASS recovery tests: alphabet, unbiased sampling, strict format, tokens, verifier separation, key rotation, fail closed");
