import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { asLegacyPublication, chronicleStatistics, freezeChronicle, isPublishedChronicle, type PublishedChronicleV1 } from "../lib/chronicle.ts";
import { DOUBLE_FACE_RULESETS } from "../lib/double-face.ts";
import { committedIdentityChanges } from "../lib/chronicle-events.ts";
import { CUPID_WIN, VAMPIRE_WIN, checkWinner, newGame, type GameState, type Roles } from "../lib/game.ts";
import { buildRecap, confirmedWinner, type CommittedStory } from "../lib/recap.ts";
import { ROLE_ORDER } from "../lib/roles.ts";
import { fixtures } from "./fixtures/chronicle-fixtures.ts";

const gameId = "a2345678-1234-4abc-8123-123456789abc";
const label = "🧑‍🌾 Phe Dân làng thắng!";
const story: CommittedStory = { partial: true, beats: [
  { phase: { kind: "night", n: 1 }, fact: { kind: "death", seat: 2, cause: "Bị Sói cắn" } },
  { phase: { kind: "night", n: 1 }, fact: { kind: "morning", deaths: 1 } },
  { phase: { kind: "day", n: 1 }, fact: { kind: "revive", seat: 2 } },
  { phase: { kind: "day", n: 1 }, fact: { kind: "vote", seat: null } },
  { phase: { kind: "day", n: 1 }, fact: { kind: "vote", seat: 2, tally: { votes: { "2": 0 }, abstentions: null } } },
  { phase: { kind: "day", n: 1 }, fact: { kind: "death", seat: 2, cause: "Bị treo cổ" } },
] };
const legacy = buildRecap({ ...newGame(), dead: { 2: "Bị treo cổ" } }, { 1: "villager", 2: "wolf" }, { 1: "An", 2: "Tên dài" }, story, label,
  { gameNo: 1, publicRevision: 3, publishedAt: 1_000 });
const current: PublishedChronicleV1 = {
  ...legacy, schemaVersion: 1, publication: "published", gameId, startedAt: 100, publishedAt: 1_000,
  events: legacy.events.map((event) => ({ ...event, id: `${gameId}:${event.sequence}` })),
  coverageDetail: { chronology: "partial", lifeStatus: "partial", roleHistory: "unknown", abilityOutcomes: "unknown", votes: "partial", timing: "complete" },
};
assert.equal(isPublishedChronicle(legacy), false);
assert.equal(freezeChronicle(legacy).publication, "legacy");
assert.equal(freezeChronicle(legacy, { gameId, startedAt: 100 }).publication, "published");
assert.ok(!("gameId" in asLegacyPublication(current)));
assert.equal(isPublishedChronicle({ ...current, publication: "preview" }), false);
assert.equal(isPublishedChronicle({ ...current, schemaVersion: 2 }), false);
assert.equal(isPublishedChronicle({ ...current, hostToken: "private" }), false);
assert.ok(isPublishedChronicle(JSON.parse(JSON.stringify(current))));
assert.deepEqual(chronicleStatistics(current), {
  players: 2, alive: 1, finalDead: 1,
  deaths: { count: 2, complete: false }, distinctDead: { count: 1, complete: false }, revivals: { count: 1, complete: false },
  completedNights: { count: 1, complete: false }, votes: { count: 2, complete: false }, durationMs: 900,
});
for (const startedAt of [null, 1_001]) {
  const withoutTime = { ...current, startedAt, coverageDetail: { ...current.coverageDetail, timing: "unknown" as const } };
  assert.ok(isPublishedChronicle(withoutTime));
  assert.equal(chronicleStatistics(withoutTime).durationMs, null);
}
assert.equal(isPublishedChronicle({ ...current, startedAt: Number.NaN }), false);
assert.equal(isPublishedChronicle({ ...current, events: Array(10_001).fill(current.events[0]) }), false);
const reversed = current.events.map((event, index) => index === 2 ? { ...event, phase: { kind: "night", n: 2 } } : event);
assert.equal(isPublishedChronicle({ ...current, events: reversed }), false);
for (const ruleset of DOUBLE_FACE_RULESETS) {
  const roster = current.roster.map((player) => ({ ...player, hand: ["seer", player.initialRoleId] }));
  const snapshot = { ...current, ruleset, roster };
  assert.ok(isPublishedChronicle(snapshot));
  assert.deepEqual(snapshot.roster[1].hand, ["seer", "wolf"]);
  assert.equal(isPublishedChronicle({ ...snapshot, roster: [{ ...roster[0], hand: ["seer"] }, roster[1]] }), false);
}
for (const fact of [{ kind: "future" }, { kind: "death", seat: 99, cause: "Bị treo cổ" }, { kind: "death", seat: 2, cause: "private note" }]) {
  const events = current.events.map((event, index) => index === 1 ? { ...event, fact } : event);
  assert.equal(isPublishedChronicle({ ...current, events }), false);
}
const ledger = readFileSync("Spec/spec-14a-verification.md", "utf8");
const roleLedger = ledger.split("### Ledger 53 vai")[1].split("## Phase 1")[0];
const audited = [...roleLedger.matchAll(/^\| `([a-z]+)` \|/gm)].map((match) => match[1]);
assert.deepEqual(audited.sort(), [...ROLE_ORDER].sort());
const example: unknown = JSON.parse(readFileSync("Spec/fixtures/chronicle-v1.json", "utf8"));
assert.ok(isPublishedChronicle(example));
assert.equal(chronicleStatistics(example).durationMs, 360_000);
assert.deepEqual(JSON.parse(readFileSync("Spec/fixtures/chronicle-v1-handoff.json", "utf8")), JSON.parse(JSON.stringify(fixtures)));
const roles = { 1: "drunk" as const, 2: "villager" as const };
const before = newGame();
const activated = { ...before, ultimate: { roles: { 1: "seer" as const } } };
const converted = { ...activated, converted: [1] };
const transitions = [
  ...committedIdentityChanges(before, activated, roles, "nightStart"),
  ...committedIdentityChanges(activated, converted, roles, "nightResolution"),
];
assert.deepEqual(transitions.map(({ roleBefore, roleAfter, factionBefore, factionAfter }) =>
  [roleBefore, roleAfter, factionBefore, factionAfter]), [["villager", "seer", "village", "village"], ["seer", "wolf", "village", "wolf"]]);
assert.deepEqual(committedIdentityChanges(converted, converted, roles, "override"), []);
const winnerCases: { roles: Roles; state?: Partial<GameState>; label: string; seats: number[] }[] = [
  { roles: { 1: "wolf", 2: "villager" }, label: "🐺 Phe Ma Sói thắng!", seats: [1] },
  { roles: { 1: "wolf", 2: "villager" }, state: { dead: { 1: "Bị treo cổ" } }, label, seats: [2] },
  { roles: { 1: "whitewolf", 2: "villager" }, state: { dead: { 2: "Bị Sói trắng giết" } }, label: "🤍 Sói trắng thắng!", seats: [1] },
  { roles: { 1: "wolf" }, state: { dead: { 1: "Bị treo cổ" } }, label: "Hòa. Không còn ai sống.", seats: [] },
  { roles: { 1: "wolf", 2: "seer", 3: "villager", 4: "cupid" },
    state: { cupidFaction: true, lovers: [2, 3], dead: { 1: "Bị treo cổ", 4: "Bị Sói cắn" } }, label: CUPID_WIN, seats: [2, 3, 4] },
  { roles: { 1: "vampire", 2: "villager" }, state: { dead: { 2: "Bị Ma cà rồng cắn" } }, label: VAMPIRE_WIN, seats: [1] },
  { roles: { 1: "wolf", 2: "hoodlum", 3: "villager", 4: "villager" },
    state: { ultimate: { hoodlum: { seat: 2, targets: [1, 4] } }, dead: { 1: "Bị treo cổ", 4: "Bị Sói cắn" } }, label, seats: [2, 3, 4] },
];
for (const fixture of winnerCases) {
  const game = { ...newGame(), ...fixture.state };
  assert.equal(checkWinner(game, fixture.roles), fixture.label);
  const winner = confirmedWinner({ ...game, winner: fixture.label }, fixture.roles);
  assert.equal(winner, fixture.label);
  const recap = buildRecap(game, fixture.roles, {}, undefined, winner, { gameNo: 1, publicRevision: 1, publishedAt: 1_000 });
  const frozen = freezeChronicle(recap, { gameId, startedAt: 100 });
  assert.ok(isPublishedChronicle(frozen));
  assert.deepEqual([...frozen.winner.seats].sort(), fixture.seats);
}
console.log("PASS: Chronicle publication discriminator, legacy compatibility, allowlist, event references, coverage, statistics and 53-role ledger");
