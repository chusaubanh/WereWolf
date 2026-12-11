import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newGame, type GameState, type Roles } from "../lib/game.ts";
import { initManualNightDraft, previewManualNight } from "../lib/manual.ts";
import { applyConsoleCommand, manualConsole, parseConsoleCommand, type ConsoleCommand } from "../lib/manual-console.ts";
import { ROLE_ORDER } from "../lib/roles.ts";
import { translateEnglish } from "../lib/translate.ts";

const roles: Roles = { 1: "wolf", 2: "guard", 3: "witch", 4: "seer", 5: "lycan", 6: "hunter",
  7: "apprentice", 8: "cupid", 9: "ghost", 10: "piper", 11: "insomniac", 12: "villager" };
const game = { ...newGame(), phase: { kind: "night", n: 2 } as const, guardLast: 5, cubRage: true };
let draft = initManualNightDraft(game, roles, 9);
const invoke = (id: string, kind: ConsoleCommand["kind"], extra?: Partial<ConsoleCommand>) =>
  applyConsoleCommand(game, roles, draft, { kind, instance: `9:night:2:${id}`, ...extra });
function commit(id: string, kind: ConsoleCommand["kind"], extra?: Partial<ConsoleCommand>) {
  const result = invoke(id, kind, extra);
  assert.ok(result.draft, result.error);
  draft = result.draft;
}
const step = (id: string) => manualConsole(game, roles, draft).steps.find((entry) => entry.id === id)!;
assert.equal(step("cupid"), undefined);
assert.ok(step("guard").abilities[0].targets.find((target) => target.seat === 5)?.reason);
assert.equal(invoke("guard", "record", { targets: [5] }).draft, undefined);
assert.equal(invoke("wolf", "record", { targets: [5, 5] }).draft, undefined);
assert.equal(invoke("seer", "record", { targets: [90] }).draft, undefined);
assert.equal(invoke("seer", "record", { ability: "poison", targets: [5] }).draft, undefined);
assert.equal(parseConsoleCommand({ kind: "record", instance: "9:night:2:seer", targets: ["5"] }), null);
commit("wolf", "record", { targets: [5, 6] });
commit("witch", "record", { ability: "save" });
commit("witch", "record", { ability: "poison", targets: [6] });
assert.deepEqual(step("witch").resources, { save: "reserved", poison: "reserved" });
assert.ok(draft.tonight.save);
commit("witch", "undo", { ability: "save" });
assert.equal(draft.tonight.poison, 6);
commit("witch", "record", { ability: "save" });
commit("witch", "acknowledge");
commit("wolf", "acknowledge");
assert.equal(invoke("wolf", "record", { targets: [2] }).draft, undefined);
commit("wolf", "record", { targets: [2], reason: "Corrected after the pack clarified." });
assert.equal(draft.tonight.save, false);
assert.equal(draft.tonight.poison, 6);
assert.equal(step("witch").decision, "needs-review");
assert.equal(draft.previewedRevision, null);
commit("seer", "record", { targets: [5] });
assert.match(step("seer").feedback!.message, /LÀ SÓI/);
assert.equal(invoke("seer", "record", { targets: [2] }).draft, undefined);
commit("seer", "record", { targets: [2], reason: "Corrected the seat." });
assert.match(step("seer").feedback!.message, /KHÔNG PHẢI SÓI/);
assert.match(draft.console!.corrections.at(-1)!.previous!.message, /LÀ SÓI/);
assert.equal(invoke("insomniac", "record").draft, undefined);
assert.equal(previewManualNight(game, roles, draft).pendingHunter, true);
assert.deepEqual(game.dead, {});

const after: GameState = { ...game, dead: { 4: "Bị Sói cắn", 9: "Hồn ma rời làng" }, witchSaveUsed: true, witchPoisonUsed: true,
  ultimate: { noWolfBiteNight: 2 } };
const afterDraft = initManualNightDraft(after, roles, 10);
const row = (id: string) => manualConsole(after, roles, afterDraft).steps.find((item) => item.id === id)!;
assert.deepEqual(row("seer").holders, [7]);
assert.equal(row("witch").eligibility, "exhausted");
assert.equal(row("wolf").eligibility, "suppressed");
assert.equal(row("ghost").eligibility, "available");
const fake = applyConsoleCommand(after, roles, afterDraft, { kind: "acknowledge", instance: "10:night:2:witch" });
assert.deepEqual(fake.draft?.tonight, afterDraft.tonight);
assert.deepEqual(fake.draft?.console?.called, ["10:night:2:witch"]);
assert.equal(manualConsole(after, { ...roles, 7: "villager" }, afterDraft).steps.find((item) => item.id === "seer")!.eligibility, "no-eligible-holder");

// Declining the Witch step uses no potion tonight, for a reserved poison and a reserved save alike.
for (const potion of ["poison", "save"] as const) {
  const saved = draft;
  draft = initManualNightDraft(game, roles, 9);
  commit("wolf", "record", { targets: [5] });
  commit("witch", "record", potion === "poison" ? { ability: "poison", targets: [6] } : { ability: "save" });
  assert.equal(step("witch").resources![potion], "reserved");
  commit("witch", "decline");
  assert.equal(draft.tonight.save, false);
  assert.equal(draft.tonight.poison, null);
  assert.deepEqual(step("witch").resources, { save: "available", poison: "available" });
  assert.equal(step("witch").decision, "declined");
  assert.equal(previewManualNight(game, roles, draft).died.includes(6), false);
  draft = saved;
}

const matrix = readFileSync("Spec/role-ability-matrix.md", "utf8");
assert.deepEqual([...matrix.matchAll(/^\| `(\w+)`/gm)].map((match) => match[1]), ROLE_ORDER);
// Every double-quoted Vietnamese literal in the console UI sources must have an English entry (dynamic template strings are covered by their quoted parts).
for (const file of ["components/NightConsole.tsx", "components/ManualDay.tsx", "components/ManualHost.tsx", "lib/manual-console.ts",
  "components/RecoveryPanel.tsx", "components/RecoverHost.tsx", "components/HostAccess.tsx"]) {
  const literals = [...readFileSync(file, "utf8").matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map((match) => match[1]).filter((value) => /[À-ỹ]/.test(value));
  assert.ok(literals.length > 0, file);
  assert.deepEqual(literals.filter((value) => translateEnglish(value) === value), [], `${file} has strings without English translation`);
}
// Host log lines and engine errors in lib/manual.ts: `${...}` slots are replaced by a sample seat before translating.
const manualSource = readFileSync("lib/manual.ts", "utf8");
const manualLiterals = [...manualSource.matchAll(/"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map((match) => match[1] ?? match[2])
  .filter((value) => /[À-ỹ]/.test(value) && !value.includes('""')).map((value) => value.replace(/\$\{[^}]*(?:\{[^}]*\}[^}]*)*\}/g, "7"));
assert.deepEqual(manualLiterals.filter((value) => translateEnglish(value) === value), [], "lib/manual.ts log/error text without English translation");
assert.equal(translateEnglish("💀 3 (Mai) chết (Bị Sói cắn)"), "💀 3 (Mai) died (Bitten by the pack)");
console.log("PASS console matrix, English coverage, authorization inputs, fake wake, inherited roles, target eligibility, corrections, dependent potions and Hunter preview");
