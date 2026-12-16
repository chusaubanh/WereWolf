import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildReplayModel, replayEvidence } from "../lib/replay.ts";
import { describeStoryFact } from "../lib/epilogue-story.ts";
import type { PublishedChronicleV1 } from "../lib/chronicle.ts";
import type { StoryFact } from "../lib/recap.ts";

const fixtures: Record<string, PublishedChronicleV1> = JSON.parse(readFileSync("Spec/fixtures/chronicle-v1-handoff.json", "utf8"));
assert.equal(Object.keys(fixtures).length, 11);
for (const [key, data] of Object.entries(fixtures)) {
  const model = buildReplayModel(data);
  if (key === "legacy") { assert.equal(model, null); continue; }
  assert.ok(model, key);
  const forward = data.events.map(({ sequence }) => model.projectAt(sequence));
  const copy = JSON.stringify(data);
  for (const frame of [...forward].reverse()) {
    assert.deepEqual(model.projectAt(model.anchors.get(frame.event.id)!), frame);
  }
  assert.equal(JSON.stringify(data), copy);
  assert.ok(forward[0].seats.every(({ life, identity, result }) => !life && !identity && !result));
  const final = forward.at(-1)!;
  assert.ok(final.final);
  assert.deepEqual(final.seats.filter(({ result }) => result?.won).map(({ seat }) => seat), [...data.winner.seats].sort((a, b) => a - b));
  for (const seat of final.seats) {
    const original = data.roster.find((p) => p.seat === seat.seat)!;
    assert.deepEqual(seat.assigned.hand, original.hand);
    assert.equal(seat.result?.role, original.finalRoleId);
    assert.equal(seat.result?.status, original.status);
    assert.equal(seat.result?.faction, original.finalFactionId);
  }
  if (key === "missing") assert.deepEqual(model.chapters.map(({ phase }) => phase.kind), ["setup", "finish"]);
}

const identity = buildReplayModel(fixtures.identityChanges)!;
const drunk = fixtures.identityChanges.roster.find(({ initialRoleId }) => initialRoleId === "drunk")!.seat;
const change = fixtures.identityChanges.events.find(({ fact }) => fact.kind === "identityChange" && fact.seat === drunk)!;
assert.equal(identity.projectAt(change.sequence - 1).seats.find(({ seat }) => seat === drunk)?.identity, undefined);
const observedDrunk = identity.projectAt(change.sequence).seats.find(({ seat }) => seat === drunk)!;
assert.equal(observedDrunk.assigned.role, "drunk");
assert.equal(observedDrunk.identity?.roleBefore, "villager");
assert.equal(observedDrunk.identity?.roleAfter, "guard");

const life = buildReplayModel(fixtures.lifeCycle)!;
const observedLife = fixtures.lifeCycle.events.flatMap(({ fact, sequence }) => fact.kind === "death" || fact.kind === "revive"
  ? [life.projectAt(sequence).seats.find(({ seat }) => seat === fact.seat)?.life?.status] : []);
assert.deepEqual(observedLife, ["dead", "alive", "dead"]);
const dusk = buildReplayModel(fixtures.duskAndSubstitution)!;
const vampire = fixtures.duskAndSubstitution.events.find(({ fact }) => fact.kind === "vampireResolved")!;
assert.ok(vampire.fact.kind === "vampireResolved");
const victim = vampire.fact.seat;
assert.ok(dusk.projectAt(vampire.sequence).seats.find(({ seat }) => seat === victim)?.scheduled);
assert.equal(dusk.projectAt(vampire.sequence).seats.find(({ seat }) => seat === victim)?.life, undefined);
const setupAndSchedule = fixtures.duskAndSubstitution.events.find(({ fact }) => fact.kind === "vampireScheduled")!;
const pending = dusk.projectAt(setupAndSchedule.sequence).seats.find(({ seat }) => seat === victim)!;
assert.ok(pending.scheduled && !pending.resolved);
assert.equal(pending.life, undefined);

const facts: StoryFact[] = [
  { kind: "setup", players: 3 }, { kind: "victory", label: "Win" }, { kind: "nightAction", action: "bite", seats: [1, 2] },
  { kind: "ultimateAction", role: "vampire", seats: [2] }, { kind: "ghostClue", letter: "A" },
  { kind: "nightOutcome", outcome: "guarded", seat: 2 }, { kind: "specialOutcome", outcome: "biteDeferred", seat: 1 },
  { kind: "investigation", check: "seer", seat: 1, matched: true, holder: { seat: 3, role: "seer" } },
  { kind: "knowledgeVerdict", check: "beholder", seerSeat: null },
  { kind: "knowledgeVerdict", check: "insomniac", neighborAwake: false },
  { kind: "knowledgeVerdict", check: "mysticseer", seat: 1, observedRole: "wolf" },
  { kind: "knowledgeVerdict", check: "auraseer", seat: 1, special: true },
  { kind: "knowledgeVerdict", check: "pi", seat: 1, hasWolf: false },
  { kind: "vampireScheduled", seat: 2 }, { kind: "vampireResolved", seat: 2, outcome: "noDeath" },
  { kind: "martyrSubstitution", condemnedSeat: 1, martyrSeat: 2 },
  { kind: "identityChange", source: "override", seat: 1, roleBefore: "villager", roleAfter: "wolf", factionBefore: "village", factionAfter: "wolf" },
  { kind: "lovers", seats: [1, 3] }, { kind: "lovers", seats: null }, { kind: "bear", growl: false },
  { kind: "morning", deaths: 1 }, { kind: "vote", seat: null, voteIndex: 1, tally: { votes: { 1: 0 }, abstentions: null } },
  { kind: "vote", seat: 1, voteIndex: 2 }, { kind: "immune", seat: 1, role: "prince" },
  { kind: "hunter", seat: null }, { kind: "hunter", seat: 2 },
  { kind: "death", seat: 1, cause: "Bị treo cổ" }, { kind: "revive", seat: 1 },
];
for (const fact of facts) assert.ok(describeStoryFact(fact, (text) => text, String), JSON.stringify(fact));
assert.deepEqual(replayEvidence(facts[2]), { kind: "target", seats: [1, 2] });
assert.equal(replayEvidence(facts[7]).holder, 3);
assert.deepEqual(replayEvidence(facts[8]).seats, []);
assert.deepEqual(replayEvidence(facts.find((fact) => fact.kind === "martyrSubstitution")!).seats, [1, 2]);
assert.equal(replayEvidence(facts.find((fact) => fact.kind === "vampireResolved")!).kind, "outcome");

const seed = fixtures.longNames;
const sequences = (events: typeof seed.events) => events.map((event, index) => ({
  ...event, sequence: index + 1, id: `${seed.gameId}:${index + 1}`,
}));
const drawLabel = "Hòa. Không còn ai sống.";
const draw = buildReplayModel({
  ...seed, winner: { label: drawLabel, faction: null, seats: [] },
  events: sequences([seed.events[0], { ...seed.events.at(-1)!, fact: { kind: "victory", label: drawLabel } }]),
});
assert.ok(draw?.projectAt(2).seats.every(({ result }) => result && !result.won));
const source = { ...seed, events: sequences([seed.events[0], ...Array.from({ length: 9998 }, (_, i) => ({
  ...seed.events[0], phase: { kind: "night" as const, n: 1 + Math.floor(i / 334) },
  fact: i % 3 === 0 ? { kind: "death" as const, seat: 1, cause: "Bị Sói cắn" as const } : { kind: "morning" as const, deaths: 1 },
})), seed.events.at(-1)!]) };
const start = performance.now();
const stress = buildReplayModel(source)!;
assert.ok(stress);
const indexed = performance.now();
assert.ok(stress.projectAt(10_000).seats[0].life?.gap);
for (let i = 0; i < 2000; i++) {
  const sequence = 1 + ((i * 997) % stress.count);
  assert.equal(stress.projectAt(sequence).event.sequence, sequence);
}
assert.equal(buildReplayModel({ ...seed, publication: "preview" }), null);
assert.equal(buildReplayModel({ ...seed, schemaVersion: 7 }), null);
assert.equal(buildReplayModel({ ...seed, events: [{ ...seed.events[0], fact: { kind: "unknown" } }, ...seed.events.slice(1)] }), null);
console.log(`PASS: replay evidence, 11 fixtures, 10,000 events; index ${(indexed - start).toFixed(1)} ms, 2,000 seeks ${(performance.now() - indexed).toFixed(1)} ms`);
