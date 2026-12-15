import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { asLegacyPublication, freezeChronicle, isLegacyRecap, isPublishedChronicle } from "../../lib/chronicle.ts";
import { committedIdentityChanges } from "../../lib/chronicle-events.ts";
import { dealDoubleFace, doubleFaceComposition } from "../../lib/double-face.ts";
import { checkWinner, newGame, type GameState, type Roles } from "../../lib/game.ts";
import { commitManualDay, commitManualNight, initManualNightDraft, recordManualAction, startManualNextNight, type ManualRecordInput } from "../../lib/manual.ts";
import { buildRecap, deathFact, recordStory, type CommittedStory, type StoryFact } from "../../lib/recap.ts";
import type { RoleId } from "../../lib/roles.ts";

const startedAt = 1_800_000_000_000;
const publishedAt = startedAt + 360_000;
let nextId = 0;
const version = { gameNo: 1, publicRevision: 8, publishedAt };

function fixture(roles: Roles, game: GameState, story?: CommittedStory, names: Record<string, string> = {}) {
  const label = checkWinner(game, roles);
  assert.ok(label);
  const recap = buildRecap(game, roles, names, story, label, version);
  const gameId = `12345678-1234-4000-8000-${String(++nextId).padStart(12, "0")}`;
  const result = freezeChronicle(recap, { gameId, startedAt });
  assert.ok(isPublishedChronicle(result));
  return result;
}

function story(facts: StoryFact[], kind: "night" | "day" = "day"): CommittedStory {
  return recordStory(undefined, { kind, n: 1 }, facts);
}

const villageRoles: Roles = { 1: "wolf", 2: "seer", 3: "villager" };
const villageGame = { ...newGame(), dead: { 1: "Bị treo cổ" } };
const villageFacts = story([{ kind: "vote", seat: 1, voteIndex: 1 }, deathFact(1, villageGame.dead[1])]);
const wolfGame = { ...newGame(), dead: { 3: "Bị Sói cắn" } };
const soloGame = { ...newGame(), dead: { 2: "Bị treo cổ", 3: "Bị Sói trắng giết" } };
const cupidGame: GameState = { ...newGame(), cupidFaction: true, lovers: [2, 3], dead: { 1: "Bị treo cổ", 4: "Bị Sói cắn" } };
const village = fixture(villageRoles, villageGame, villageFacts);
const wolf = fixture(villageRoles, wolfGame, story([deathFact(3, wolfGame.dead[3])], "night"));
const solo = fixture({ 1: "whitewolf", 2: "villager", 3: "seer" }, soloGame,
  recordStory(story([deathFact(2, soloGame.dead[2])]), { kind: "night", n: 2 }, [deathFact(3, soloGame.dead[3])]));
const cupid = fixture({ ...villageRoles, 4: "cupid" }, cupidGame,
  recordStory(story([{ kind: "lovers", seats: [2, 3] }, deathFact(4, cupidGame.dead[4])], "night"),
    { kind: "day", n: 1 }, [deathFact(1, cupidGame.dead[1])]));

const ruleset = "double-secret-roles";
const hands = dealDoubleFace(ruleset, [1, 2, 3, 4, 5, 6, 7], doubleFaceComposition(7),
  (composition) => Object.entries(composition).flatMap(([id, count]) => Array<RoleId>(count).fill(id as RoleId)));
const doubleRoles = Object.fromEntries(Object.entries(hands).map(([seat, hand]) => [seat, hand[0]]));
const doubleFace = fixture(doubleRoles, { ...newGame(), doubleFace: { ruleset, hands }, dead: { 4: "Bị treo cổ", 5: "Bị treo cổ" } },
  recordStory(story([deathFact(4, "Bị treo cổ")]), { kind: "day", n: 2 }, [deathFact(5, "Bị treo cổ")]));

function resolve(game: GameState, roles: Roles, ...inputs: Omit<ManualRecordInput, "mode">[]) {
  let draft = initManualNightDraft(game, roles, 1);
  for (const input of inputs) {
    const result = recordManualAction(game, roles, draft, { ...input, mode: "record" });
    assert.ok(result.draft, result.error);
    draft = result.draft;
  }
  const result = commitManualNight(game, roles, draft, {}, 0);
  assert.ok(result.game && result.facts, result.error);
  return { game: result.game, facts: result.facts };
}

const changeRoles: Roles = { 1: "wolf", 2: "drunk", 3: "doppelganger", 4: "seer", 5: "cursed", 6: "villager", 7: "villager" };
const first: GameState = { ...newGame(), ultimate: { reserve: "guard" } };
const firstDawn = resolve(first, changeRoles, { stepId: "doppelganger", target: 4 }, { stepId: "wolf", target: 4 });
let changes = story([...firstDawn.facts, ...committedIdentityChanges(first, firstDawn.game, changeRoles, "nightResolution")], "night");
const firstDay = commitManualDay(firstDawn.game, changeRoles, null, {}, 1, 1).game!;
changes = recordStory(changes, firstDay.phase, [{ kind: "vote", seat: null, voteIndex: 1 }]);
const second = startManualNextNight(firstDay, changeRoles, 1, 1).game!;
const secondDawn = resolve(second, changeRoles, { stepId: "wolf", target: 5 });
changes = recordStory(changes, second.phase, [...secondDawn.facts, ...committedIdentityChanges(second, secondDawn.game, changeRoles, "nightResolution")]);
const secondDay = commitManualDay(secondDawn.game, changeRoles, 1, {}, 1, 2).game!;
changes = recordStory(changes, secondDay.phase, [{ kind: "vote", seat: 1, voteIndex: 1 }, deathFact(1, secondDay.dead[1])]);
const third = startManualNextNight(secondDay, changeRoles, 1, 1).game!;
changes = recordStory(changes, third.phase, committedIdentityChanges(secondDay, third, changeRoles, "nightStart"));
const thirdDawn = resolve(third, changeRoles);
changes = recordStory(changes, third.phase, thirdDawn.facts);
const thirdDay = commitManualDay(thirdDawn.game, changeRoles, 5, {}, 1, 3).game!;
changes = recordStory(changes, thirdDay.phase, [{ kind: "vote", seat: 5, voteIndex: 1 }, deathFact(5, thirdDay.dead[5])]);
const identityChanges = fixture(changeRoles, thirdDay, changes);
assert.deepEqual(identityChanges.events.flatMap(({ phase, fact }) =>
  fact.kind === "identityChange" ? [[phase.n, fact.seat, fact.roleAfter, fact.factionAfter]] : []), [
  [1, 3, "seer", "village"], [2, 5, "wolf", "wolf"], [3, 2, "guard", "village"],
]);

const lifeCycle = fixture(villageRoles, villageGame,
  recordStory(story([deathFact(1, "Điều chỉnh của quản trò"), { kind: "revive", seat: 1 }], "night"), { kind: "day", n: 1 },
    [{ kind: "vote", seat: 1, voteIndex: 1 }, deathFact(1, "Bị treo cổ")]));

const duskRoles: Roles = { 1: "wolf", 2: "vampire", 3: "martyr", 4: "villager", 5: "villager", 6: "villager" };
const duskNight = resolve(newGame(), duskRoles, { stepId: "vampire", target: 4 });
const duskDay = commitManualDay(duskNight.game, duskRoles, 1, {}, 1, 1, true, true);
assert.ok(duskDay.game && duskDay.facts);
let duskStory = recordStory(story(duskNight.facts, "night"), duskDay.game.phase, [
  { kind: "vote", seat: 1, voteIndex: 1 }, ...duskDay.facts, deathFact(3, duskDay.game.dead[3]), deathFact(4, duskDay.game.dead[4]),
]);
let duskGame = duskDay.game;
for (const seat of [2, 1]) {
  const night = startManualNextNight(duskGame, duskRoles, 1, 1).game!;
  const morning = resolve(night, duskRoles);
  duskStory = recordStory(duskStory, night.phase, morning.facts);
  duskGame = commitManualDay(morning.game, duskRoles, seat, {}, 1, 1).game!;
  duskStory = recordStory(duskStory, duskGame.phase, [{ kind: "vote", seat, voteIndex: 1 }, deathFact(seat, duskGame.dead[seat])]);
}
const duskAndSubstitution = fixture(duskRoles, duskGame, duskStory);
const missing = fixture(villageRoles, villageGame);
missing.startedAt = null;
missing.coverageDetail = { chronology: "unknown", lifeStatus: "unknown", roleHistory: "unknown", abilityOutcomes: "unknown", votes: "unknown", timing: "unknown" };
assert.ok(isPublishedChronicle(missing));

const legacy = asLegacyPublication(buildRecap(villageGame, villageRoles, {}, undefined, village.winner.label, version));
assert.ok(isLegacyRecap(legacy));
const largeRoles: Roles = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, i === 0 ? "wolf" : "villager"]));
const longNames = fixture(largeRoles, villageGame, villageFacts,
  Object.fromEntries(Object.keys(largeRoles).map((seat) => [seat, `Người chơi Nguyễn P. ${seat.padStart(2, "0")}`])));

export const fixtures = { village, wolf, solo, cupid, doubleFace, identityChanges, lifeCycle, duskAndSubstitution, missing, legacy, longNames };
if (process.argv.includes("--write")) {
  writeFileSync("Spec/fixtures/chronicle-v1-handoff.json", `${JSON.stringify(fixtures, null, 2)}\n`);
}
