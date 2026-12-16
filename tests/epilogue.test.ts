import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { epilogueModel, epiloguePublication, formatEpilogueDuration, storyChapters } from "../lib/epilogue.ts";
import { describeStoryFact } from "../lib/epilogue-story.ts";
import { translateEnglish } from "../lib/translate.ts";
import type { StoryFact } from "../lib/recap.ts";
import { buildRecap } from "../lib/recap.ts";
import { checkWinner, newGame, type Roles } from "../lib/game.ts";
import { freezeChronicle } from "../lib/chronicle.ts";

const input: Record<string, unknown> = JSON.parse(readFileSync("Spec/fixtures/chronicle-v1-handoff.json", "utf8"));
assert.equal(Object.keys(input).length, 11);
for (const [key, stored] of Object.entries(input)) {
  const publication = epiloguePublication(stored);
  assert.ok(publication, key);
  if (publication.kind === "legacy") {
    assert.equal(key, "legacy");
    assert.ok(!("gameId" in publication.snapshot));
    continue;
  }
  const { snapshot } = publication;
  const model = epilogueModel(snapshot);
  assert.deepEqual(model.chapters.flatMap(({ events }) => events), snapshot.events, key);
  assert.deepEqual(epilogueModel(structuredClone(snapshot)), model);
  assert.deepEqual(model.roster.map(({ hand }) => hand), snapshot.roster.map(({ hand }) => hand));
  assert.ok(model.highlights.length <= 3);
  assert.equal(new Set(model.highlights.map(({ id }) => id)).size, model.highlights.length);
  for (const highlight of model.highlights) {
    const chapter = model.chapters.find(({ id }) => id === highlight.chapterId);
    assert.ok(chapter && highlight.evidence.every((event) => chapter.events.includes(event)));
  }
  if (key === "missing") {
    assert.equal(model.stats.durationMs, null);
    assert.deepEqual(model.highlights, []);
  }
  if (key === "lifeCycle") {
    assert.equal(model.stats.deaths.count, 2);
    assert.equal(model.stats.revivals.count, 1);
    assert.equal(model.stats.finalDead, 1);
  }
  if (key === "longNames") assert.equal(model.roster.length, 20);
  if (key === "cupid") assert.ok(model.roster.some(({ seat, status }) => status === "dead" && snapshot.winner.seats.includes(seat)));
}
const village = epiloguePublication(input.village);
assert.ok(village?.kind === "published");
const { snapshot } = village;
assert.equal(epiloguePublication({ ...snapshot, publication: "preview" }), null);
assert.equal(epiloguePublication({ ...snapshot, schemaVersion: 999 }), null);
assert.equal(epiloguePublication({ ...snapshot, privateField: "synthetic" }), null);
assert.equal(epiloguePublication({ ...snapshot, events: [snapshot.events[0], { kind: "unknown" }] }), null);
const chapter = storyChapters(snapshot.events).find(({ phase }) => phase.kind === "day");
assert.ok(chapter);
const found = chapter.events.find(({ fact }) => fact.kind === "vote");
assert.ok(found && found.fact.kind === "vote");
const vote = { ...found.fact, voteIndex: 2 as const };
const repeatedPhase = { ...snapshot, events: snapshot.events.flatMap((event) => event === found
  ? [event, { ...event, fact: vote }]
  : [event]).map((event, index) => ({ ...event, sequence: index + 1, id: `${snapshot.gameId}:${index + 1}` })) };
assert.equal(epiloguePublication(repeatedPhase)?.kind, "published");
const second = epilogueModel(repeatedPhase).highlights.find(({ kind }) => kind === "doubleVote");
assert.ok(second?.evidence.length === 2);
const name = (seat: number) => `Seat ${seat}`;
assert.match(describeStoryFact(vote, translateEnglish, name)!, /^Second vote/);
assert.match(describeStoryFact({ kind: "knowledgeVerdict", check: "mysticseer", seat: 2, observedRole: "wolf" }, translateEnglish, name)!, /Seat 2.*Werewolf/);
assert.match(describeStoryFact({ kind: "investigation", check: "seer", seat: 2, matched: true }, translateEnglish, name)!, /^Seat 2/);
assert.equal(describeStoryFact({ kind: "future" } as unknown as StoryFact, translateEnglish, name), null);
const roles: Roles = { 1: "wolf", 2: "seer", 3: "villager" };
const draw = { ...newGame(), dead: { "1": "Bị Sói cắn", "2": "Bị Sói cắn", "3": "Bị Sói cắn" } };
const drawWinner = checkWinner(draw, roles);
assert.ok(drawWinner);
const drawPublication = freezeChronicle(
  buildRecap(draw, roles, {}, undefined, drawWinner, { gameNo: 1, publicRevision: 3, publishedAt: 2 }),
  { gameId: snapshot.gameId, startedAt: 1 },
);
assert.equal(epiloguePublication(drawPublication)?.kind, "published");
assert.equal(drawPublication.winner.faction, null);
assert.deepEqual(drawPublication.winner.seats, []);
assert.equal(formatEpilogueDuration(65_999, "vi"), "1 phút 5 giây");
assert.match(formatEpilogueDuration(65_999, "en"), /^1 min 5 sec$/);
assert.equal(formatEpilogueDuration(3_755_670, "vi"), "1 giờ 2 phút");
assert.equal(formatEpilogueDuration(360_000, "en"), "6 min");
console.log("PASS: 11 Epilogue fixtures, publication boundary, ordered chapters, deterministic evidence, historical verdict and observed counts");
