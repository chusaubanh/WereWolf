import assert from "node:assert/strict";
import { readDeckConfig, validateDeck, villagerAdjustment, type DeckConfig } from "../lib/deck.ts";
import { GUIDED_ROLES } from "../lib/guided.ts";
import { MAX_PLAYERS, MIN_ROOM_PLAYERS, PRESETS, ROLE_ORDER, type Composition } from "../lib/roles.ts";

const config = (composition: Composition, mode: DeckConfig["mode"] = "manual"): DeckConfig =>
  ({ composition, mode, discussionMinutes: 3 });
const issues = (composition: Composition, cards: number, mode?: DeckConfig["mode"]) => validateDeck(config(composition, mode), cards).issues;

for (const preset of PRESETS) {
  for (let n = MIN_ROOM_PLAYERS; n <= MAX_PLAYERS; n++) {
    const composition = preset.make(n);
    assert.equal(issues(composition, n).some((issue) => issue.severity === "error"), false, `${preset.id} · ${n}`);
    const unsupported = ROLE_ORDER.some((id) => composition[id] && !GUIDED_ROLES.includes(id));
    assert.equal(issues(composition, n, "guided").some((issue) => issue.code === "guided_incompatible"), unsupported);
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
console.log("PASS deck unit tests: five presets across all playable sizes, Guided compatibility, invalid inputs, balance warnings, and explicit sizing");
