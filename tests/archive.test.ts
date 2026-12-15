import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ArchiveError, jsonBytes, makeBackup, makeLocalGame, normalizeTitle, parseBackup,
  readLocalGame, redact, samePublication, validateSnapshot, type BackupEntry } from "../lib/archive/contract.ts";
import type { PublishedChronicleV1 } from "../lib/chronicle.ts";

const fixtures = JSON.parse(readFileSync("Spec/fixtures/chronicle-v1-handoff.json", "utf8")) as Record<string, PublishedChronicleV1>;
const now = 1_797_300_000_000;
const fail = (task: () => unknown, code: string) => assert.throws(task, (error) => error instanceof ArchiveError && error.code === code);
const entries: BackupEntry[] = [];
for (const [key, value] of Object.entries(fixtures)) {
  if (key === "legacy") { fail(() => validateSnapshot(value), "invalid"); continue; }
  const game = makeLocalGame({ snapshot: value, title: "Lịch sử <b>literal</b>", nameMode: "seat-only", favorite: true },
    "saved-from-game", crypto.randomUUID(), now);
  assert.deepEqual(game.snapshot.events, value.events, key);
  assert.ok(game.snapshot.roster.every((player) => player.displayName === ""));
  assert.deepEqual(readLocalGame(game.entry, game.snapshot), game);
  assert.ok(samePublication(game.snapshot, value));
  entries.push({ snapshot: game.snapshot, favorite: true, title: game.entry.title, nameMode: "seat-only" });
}
assert.equal(entries.length, 10);
const snapshot = fixtures.longNames;
assert.ok(samePublication(snapshot, Object.fromEntries(Object.entries(snapshot).reverse()) as PublishedChronicleV1));
assert.equal(samePublication(snapshot, { ...snapshot, publicRevision: snapshot.publicRevision + 1 }), false);
fail(() => validateSnapshot({ ...snapshot, publication: "preview" }), "invalid");
fail(() => validateSnapshot({ ...snapshot, schemaVersion: 2 }), "invalid");
fail(() => validateSnapshot({ ...snapshot, publishedAt: Number.MAX_SAFE_INTEGER }), "invalid");
fail(() => validateSnapshot({ ...snapshot, recoveryCode: "fixture-only" }), "invalid");
fail(() => validateSnapshot({ ...snapshot, events: [snapshot.events[0], { ...snapshot.events[1], id: "wrong" }] }), "invalid");
const backup = makeBackup(entries, now);
assert.equal(parseBackup(backup).entries.length, 10);
assert.equal(parseBackup(backup).entries[0].title, entries[0].title);
assert.equal(parseBackup(backup).invalid, 0);
fail(() => parseBackup(backup.replace('"backupVersion":1', '"backupVersion":2')), "version");
fail(() => parseBackup(backup.replace('"favorite":true', '"__proto__":{},"favorite":true')), "invalid");
fail(() => parseBackup(backup.replace('"favorite":true', '"constructor":{},"favorite":true')), "invalid");
fail(() => parseBackup("broken"), "invalid");
fail(() => parseBackup(JSON.stringify({ ...JSON.parse(backup), entries: Array(201).fill(null) })), "limit");
let nested: unknown = null;
for (let i = 0; i < 30; i++) nested = [nested];
fail(() => parseBackup(JSON.stringify({ ...JSON.parse(backup), entries: [nested] })), "limit");
const mixed = JSON.parse(backup);
mixed.entries.push({ ...mixed.entries[0], source: "saved-from-game" }, { ...mixed.entries[0], snapshot });
assert.equal(parseBackup(JSON.stringify(mixed)).invalid, 2);
assert.equal(normalizeTitle("   "), null);
assert.equal(normalizeTitle("  🐺  "), "🐺");
fail(() => normalizeTitle("🐺".repeat(101)), "invalid");
const local = makeLocalGame({ snapshot, favorite: false, title: null, nameMode: "keep-names" }, "imported-unverified", crypto.randomUUID(), now);
fail(() => readLocalGame({ ...local.entry, gameId: fixtures.village.gameId }, local.snapshot), "corrupt");
fail(() => readLocalGame(local.entry, redact(local.snapshot)), "corrupt");
assert.ok(jsonBytes("🐺") > "🐺".length);
console.log("PASS: archive contract, 10 publications, legacy refusal, privacy, equality, backup limits and metadata corruption");
