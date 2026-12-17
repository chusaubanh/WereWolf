import assert from "node:assert/strict";
import { makeMatchConfig, readDeckConfig, readMatchConfig, validateDeck, villagerAdjustment, type DeckConfig } from "../lib/deck.ts";
import { DECK_COLLECTIONS, DECK_IDS } from "../lib/deck-collections.ts";
import { dealDoubleFace, doubleFaceAbilities, doubleFaceComposition } from "../lib/double-face.ts";
import { checkWinner, gameFaction, hang, hasRolePower, isAlive, kill, newGame, seerSeesWolf, type GameState, type Roles } from "../lib/game.ts";
import { dayVoters, parseDayDecision, resolveDayDecision, reviewDayAction } from "../lib/manual-day.ts";
import { MAX_PLAYERS, MIN_ROOM_PLAYERS, PRESETS, ROLES, ROLE_ORDER, type Composition } from "../lib/roles.ts";

const config = (composition: Composition, mode: DeckConfig["mode"] = "manual"): DeckConfig =>
  ({ composition, mode, discussionMinutes: 3 });
const issues = (composition: Composition, cards: number, mode?: DeckConfig["mode"]) => validateDeck(config(composition, mode), cards).issues;

{
  const cards: Roles = { 1: "cupid", 2: "villager", 3: "seer" };
  const current: GameState = { ...newGame(), cupidFaction: true };
  assert.equal(ROLES.cupid.team, "solo");
  assert.equal(gameFaction(current, cards, 1), "solo");
  assert.equal(gameFaction({ ...current, lovers: [2, 3] }, cards, 1), "cupid");
  assert.equal(gameFaction({ ...current, cupidBondBroken: true }, cards, 1), "village");
  assert.equal(gameFaction(newGame(), cards, 1), "village", "legacy room");
  assert.deepEqual(doubleFaceAbilities(["wolf", "cupid"]), ["cupid"]);
  assert.deepEqual(doubleFaceAbilities(["cupid", "villager"]), ["cupid"]);
}

for (const preset of PRESETS) {
  for (let n = MIN_ROOM_PLAYERS; n <= MAX_PLAYERS; n++) {
    const composition = preset.make(n);
    assert.equal(issues(composition, n).some((issue) => issue.severity === "error"), false, `${preset.id} · ${n}`);
  }
}

for (const value of [null, "", 1.5, -1, 1e100, NaN, Infinity]) {
  assert.equal(readDeckConfig({ ...config({}), composition: { wolf: value } }), null);
}
assert.equal(readDeckConfig({ ...config({}), mode: "auto" }), null);
assert.equal(readDeckConfig({ ...config({}), composition: { fake: 1 } }), null);
assert.equal(readDeckConfig({ ...config({}), composition: JSON.parse('{"__proto__":1}') }), null);
assert.deepEqual(readDeckConfig({ ...config({ wolf: 1, villager: 0 }), presetId: "classic" }), { ...config({ wolf: 1 }), presetId: "classic" });
assert.ok(issues({ wolf: 1, villager: 3 }, 5).some((issue) => issue.code === "count_mismatch"));
assert.ok(issues({ wolf: 1, seer: 2, villager: 2 }, 5).some((issue) => issue.code === "copy_limit"));
assert.ok(issues({ wolf: 2, villager: 2 }, 4).some((issue) => issue.code === "wolf_parity"));
assert.ok(issues({ wolf: 1, mayor: 1, villager: 3 }, 5).some((issue) => issue.code === "host_action" && issue.severity === "warning"));
assert.ok(issues({ wolf: 1, cursed: 1, villager: 3 }, 5).some((issue) => issue.code === "can_convert" && issue.severity === "info"));
assert.ok(issues({ wolf: 1, apprentice: 1, mason: 1, villager: 2 }, 5).every((issue) => issue.severity !== "error"));
assert.equal(villagerAdjustment({ wolf: 1, villager: 3 }, 5), 1);
assert.equal(villagerAdjustment({ wolf: 1, villager: 3 }, 3), -1);
assert.equal(villagerAdjustment({ wolf: 1, seer: 1 }, 1), null);
assert.equal(readMatchConfig(config({ wolf: 1, villager: 3 }))?.deckId, "classic");
assert.equal(readMatchConfig(config({ wolf: 1, tanner: 1, villager: 3 }))?.deckId, "expanded");
assert.equal(readMatchConfig(config({ wolf: 1 }, "guided")), null);
assert.equal(readMatchConfig(config({ wolf: 1 }, "guided"), true)?.mode, "manual");
assert.equal(readMatchConfig(makeMatchConfig("classic", config({ tanner: 1 }))), null);
assert.equal(readMatchConfig({ ...makeMatchConfig("classic", config({})), rulesVersion: 2 }), null);
for (const deckId of DECK_IDS) {
  for (const preset of PRESETS.filter(({ id }) => DECK_COLLECTIONS[deckId].presets.includes(id))) {
    for (let n = MIN_ROOM_PLAYERS; n <= MAX_PLAYERS; n++) {
      const draft = makeMatchConfig(deckId, { ...config(preset.make(n)), presetId: preset.id });
      assert.deepEqual(readMatchConfig(draft), draft);
    }
  }
}
for (const n of [6, 7, 8, 9, 10]) {
  const double = makeMatchConfig("double-face", config(doubleFaceComposition(n)));
  assert.equal(validateDeck(double, n).issues.length, n >= 7 && n <= 9 ? 0 : 1);
}
const seats = [1, 3, 5, 7, 9, 11, 13];
const abilities = doubleFaceComposition(seats.length);
const pub = dealDoubleFace("double-public-role", seats, abilities, (pool) => pool.wolf
  ? ["wolf", "wolf", "villager", "villager", "villager", "villager", "villager"]
  : ["seer", "hunter", "witch", "cupid", "guard", "elder", "scapegoat"]);
assert.deepEqual(pub[1], ["seer", "wolf"]);
const hands = dealDoubleFace("double-secret-roles", seats, abilities, () => [
  "wolf", "wolf", "guard", "hunter", "seer", "witch", "elder", "scapegoat", "cupid", "villager", "villager", "villager", "villager", "villager",
]);
const roles: Roles = { 1: "wolf", 3: "guard", 5: "seer", 7: "elder", 9: "cupid", 11: "villager", 13: "villager" };
const game: GameState = { ...newGame(), doubleFace: { ruleset: "double-secret-roles", hands }, cupidFaction: true };
assert.deepEqual(hands[1], ["wolf", "wolf"]);
assert.equal(seerSeesWolf(game, roles, 1), true);
assert.equal(seerSeesWolf(game, roles, 3), false);
assert.equal(hasRolePower(game, roles, 3, "guard"), true);
assert.equal(hasRolePower(game, roles, 3, "hunter"), true);
assert.deepEqual(kill(game, roles, 3, "Test").g.pendingHunterSeats, [3]);
assert.equal(checkWinner({ ...game, dead: { 3: "Test", 5: "Test", 7: "Test", 9: "Test", 11: "Test" } }, roles), null);
assert.match(checkWinner({ ...game, dead: { 3: "Test", 5: "Test", 7: "Test", 9: "Test", 11: "Test", 13: "Test" } }, roles)!, /Phe Ma Sói/);
const day: GameState = { ...game, phase: { kind: "day", n: 1 } };
const elderHanged = hang(day, roles, 7);
assert.ok(!isAlive(elderHanged.g, 7));
assert.equal(hasRolePower(elderHanged.g, roles, 3, "hunter"), true);
assert.equal(hasRolePower(elderHanged.g, roles, 3, "guard"), true);
assert.deepEqual(kill(elderHanged.g, roles, 3, "Test").g.pendingHunterSeats, [3]);
const tally = parseDayDecision(day, roles, { kind: "tally", votes: { 1: 2, 5: 2 }, abstentions: 3, complete: true, nextVoters: [5, 3] })!;
assert.deepEqual(resolveDayDecision(day, roles, tally), { seat: 7, scapegoatVoters: [3, 5] });
const tied = reviewDayAction("day", day, roles, 7, {}, 1, 1, true, false, [3, 5]);
assert.equal(tied.review?.deaths[0], 7);
assert.deepEqual(dayVoters({ ...tied.game!, phase: { kind: "day", n: 2 } }, roles), [3, 5]);
console.log("PASS deck unit tests: five presets across all playable sizes, invalid inputs, balance warnings, and explicit sizing");
