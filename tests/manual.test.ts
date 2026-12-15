import assert from "node:assert/strict";
import { canSecondWolfBite, checkWinner, CULT_WIN, CUPID_WIN, emptyTonight, kill, LONE_WOLF_WIN, newGame, nightHolders, resolveNight, startNight, VAMPIRE_WIN, type GameState, type Roles } from "../lib/game.ts";
import { dayCandidates, dayVoters, parseDayDecision, resolveDayDecision, reviewDayAction } from "../lib/manual-day.ts";
import { buildRecap, recordStory, type CommittedStory } from "../lib/recap.ts";
import {
  applyManualOverride,
  commitManualDay,
  commitManualHunter,
  commitManualNight,
  initManualNightDraft,
  previewManualNight,
  recordManualAction,
  resolvePlayerRole,
  startManualNextNight,
  toPublicGameState,
  ultimateNightResult,
  type ManualRecordInput,
} from "../lib/manual.ts";
import { NIGHT_STEPS } from "../lib/roles.ts";

const names = (roles: Roles) =>
  Object.fromEntries(Object.keys(roles).map((s) => [s, `Người ${s}`]));

function recordNight(game: GameState, roles: Roles, ...inputs: Omit<ManualRecordInput, "mode">[]) {
  let draft = initManualNightDraft(game, roles, 1);
  for (const input of inputs) {
    const result = recordManualAction(game, roles, draft, { mode: "record", ...input });
    assert.ok(result.draft, result.error);
    draft = result.draft;
  }
  return draft;
}

{
  const roles: Roles = { 1: "wolf", 2: "wolfcub", 3: "diseased", 4: "villager", 5: "villager", 6: "villager", 7: "villager" };
  const night = resolveNight({ ...newGame(), tonight: { ...emptyTonight(), wolf: 3 } }, roles).g;
  assert.equal(night.ultimate?.noWolfBiteNight, 2);
  const day = commitManualDay(night, roles, 2, names(roles), 1, 0).game!;
  const next = startNight(day, roles);
  assert.equal(next.cubRage, true);
  assert.equal(canSecondWolfBite(next, roles), false);
  assert.deepEqual(resolveNight({ ...next, tonight: { ...emptyTonight(), wolf: 4, wolf2: 5 } }, roles).died, []);
}

{
  const roles: Roles = { 1: "wolf", 2: "vampire", 3: "troublemaker", 4: "martyr", 5: "tanner", 6: "hunter", 7: "villager" };
  const game = newGame();
  const draft = recordNight(game, roles, { stepId: "troublemaker" }, { stepId: "vampire", target: 6 });
  const dawn = commitManualNight(game, roles, draft, names(roles), 0);
  const day = dawn.game!;
  assert.deepEqual(dawn.facts?.filter(({ kind }) => kind === "vampireScheduled"), [{ kind: "vampireScheduled", seat: 6 }]);
  assert.equal(day.ultimate?.vampireTarget, 6);
  const firstVote = commitManualDay(day, roles, 5, names(roles), 1, 1, true, true);
  const first = firstVote.game!;
  assert.deepEqual(firstVote.facts, [{ kind: "martyrSubstitution", condemnedSeat: 5, martyrSeat: 4 }]);
  assert.equal(first.dead[4], "Hy sinh thay người bị xử");
  assert.equal(first.dead[5], undefined);
  assert.equal(first.dayVoteDone, false);
  assert.equal(first.winner, null);
  assert.equal(first.dead[6], undefined);
  const secondVote = commitManualDay(first, roles, null, names(roles), 1, 2);
  const second = secondVote.game!;
  assert.deepEqual(secondVote.facts, [{ kind: "vampireResolved", seat: 6, outcome: "died" }]);
  assert.equal(second.dead[6], "Bị Ma cà rồng cắn");
  assert.deepEqual(second.pendingHunterSeats, [6]);
  assert.equal(commitManualHunter(second, roles, null, names(roles), 1, 3).game?.pendingHunter, false);
  assert.deepEqual(commitManualDay(day, roles, 6, names(roles), 1, 1).facts, []);
  const deadTarget = { ...first, dead: { ...first.dead, 6: "Điều chỉnh của quản trò" } };
  assert.deepEqual(commitManualDay(deadTarget, roles, null, names(roles), 1, 2).facts,
    [{ kind: "vampireResolved", seat: 6, outcome: "noDeath" }]);
  const singleVote = { ...day, ultimate: { ...day.ultimate, secondVote: false, vampireTarget: 7 } };
  const hunterVote = commitManualDay(singleVote, roles, 6, names(roles), 1, 1);
  assert.ok(hunterVote.game?.pendingHunter);
  assert.deepEqual(hunterVote.facts, []);
  const hunterResolution = commitManualHunter(hunterVote.game, roles, null, names(roles), 1, 2);
  assert.deepEqual(hunterResolution.facts, [{ kind: "vampireResolved", seat: 7, outcome: "died" }]);
  assert.equal(hunterResolution.game?.dead[7], "Bị Ma cà rồng cắn");
}

{
  const roles: Roles = { 1: "wolf", 2: "seer", 3: "auraseer", 4: "mysticseer", 5: "beholder", 6: "pi", 7: "insomniac", 8: "villager" };
  const game = newGame();
  const draft = recordNight(game, roles, { stepId: "seer", target: 1 }, { stepId: "auraseer", target: 2 },
    { stepId: "mysticseer", target: 1 }, { stepId: "beholder" }, { stepId: "pi", target: 8 }, { stepId: "wolf", target: 4 });
  assert.equal(ultimateNightResult(game, roles, draft, "auraseer"), "Có vai đặc biệt.");
  assert.equal(ultimateNightResult(game, roles, draft, "mysticseer"), "wolf");
  assert.equal(ultimateNightResult(game, roles, draft, "beholder"), 2);
  assert.equal(ultimateNightResult(game, roles, draft, "pi"), "Có ít nhất một Sói.");
  assert.equal(ultimateNightResult(game, roles, draft, "insomniac"), "Có ít nhất một hàng xóm đã thức.");
  const day = commitManualNight(game, roles, draft, names(roles), 0).game!;
  assert.deepEqual(day.ultimate?.used, ["pi"]);
  const nextNight = startNight({ ...day, dayVoteDone: true }, roles);
  assert.ok(recordManualAction(nextNight, roles, initManualNightDraft(nextNight, roles, 1), { stepId: "pi", mode: "record", target: 8 }).error);
}

{
  const roles: Roles = { 1: "wolf", 2: "dreamwolf", 3: "oldman", 4: "ghost", 5: "toughguy", 6: "priest", 7: "oldhag", 8: "spellcaster", 9: "villager" };
  const game = newGame();
  const wolf = NIGHT_STEPS.find((step) => step.id === "wolf")!;
  assert.deepEqual(nightHolders(game, roles, wolf), [1]);
  assert.deepEqual(nightHolders(kill(game, roles, 1, "Bị treo cổ").g, roles, wolf), [1, 2]);
  const draft = recordNight(game, roles, { stepId: "wolf", target: 5 }, { stepId: "priest", target: 9 },
    { stepId: "oldhag", target: 8 }, { stepId: "spellcaster", target: 7 });
  const firstResolution = commitManualNight(game, roles, draft, names(roles), 0);
  const day = firstResolution.game!;
  assert.ok(firstResolution.facts?.some((fact) => fact.kind === "specialOutcome" && fact.outcome === "biteDeferred" && fact.seat === 5));
  assert.equal(day.dead[4], "Hồn ma rời làng");
  assert.equal(day.dead[5], undefined);
  assert.equal(day.ultimate?.delayedBites?.[5], 2);
  assert.equal(day.ultimate?.silenced, 7);
  assert.equal(dayCandidates(day, roles).includes(8), false);
  const night = startNight({ ...day, dayVoteDone: true }, roles);
  const secondDraft = recordNight(night, roles, { stepId: "wolf", target: 9 }, { stepId: "ghost", note: "Á" });
  const secondResolution = commitManualNight(night, roles, secondDraft, names(roles), 1);
  const second = secondResolution.game!;
  assert.ok(secondResolution.facts?.some((fact) => fact.kind === "specialOutcome" && fact.outcome === "blessed" && fact.seat === 9));
  assert.equal(second.dead[5], "Vết cắn phát tác");
  assert.equal(second.dead[9], undefined);
  assert.equal(second.ultimate?.blessing, undefined);
  assert.equal(second.ultimate?.ghostClue, "Á");
  assert.equal(resolveNight(startNight({ ...second, dayVoteDone: true }, roles), roles).g.dead[3], "Ông lão qua đời");
}

{
  const roles: Roles = { 1: "wolf", 2: "drunk", 3: "doppelganger", 4: "seer", 5: "hoodlum", 6: "cultleader", 7: "pacifist", 8: "ultimateidiot" };
  const game: GameState = { ...newGame(), ultimate: { reserve: "guard" } };
  assert.equal(resolvePlayerRole(roles, game, 2), "villager");
  const draft = recordNight(game, roles, { stepId: "wolf", target: 4 }, { stepId: "doppelganger", target: 4 },
    { stepId: "hoodlum", target: 4, target2: 1 }, { stepId: "cultleader", target: 7 });
  const day = commitManualNight(game, roles, draft, names(roles), 0).game!;
  assert.deepEqual(day.ultimate?.hoodlum?.targets, [4, 1]);
  assert.equal(resolvePlayerRole(roles, day, 3), "seer");
  assert.ok("error" in resolveDayDecision(day, roles, { kind: "tally", votes: { 1: 2 }, abstentions: null, complete: true }));
  const second = startNight({ ...day, dayVoteDone: true }, roles);
  assert.equal(resolvePlayerRole(roles, second, 3), "seer");
  assert.equal(resolvePlayerRole(roles, second, 2), "villager");
  const third = startNight({ ...second, phase: { kind: "day", n: 2 }, dayVoteDone: true }, roles);
  assert.equal(resolvePlayerRole(roles, third, 2), "guard");
  const cult = { ...day, dead: { 1: "Bị treo cổ", 2: "Bị treo cổ", 3: "Bị treo cổ", 4: "Bị Sói cắn", 5: "Bị treo cổ", 8: "Bị treo cổ" } };
  assert.equal(checkWinner(cult, roles), CULT_WIN);
  const hoodlum = { ...day, dead: { ...cult.dead } };
  delete (hoodlum.dead as Record<number, string>)[5];
  assert.ok(buildRecap(hoodlum, roles, names(roles), undefined, "🧑‍🌾 Phe Dân làng thắng!", { gameNo: 1, publicRevision: 1 }).winner.seats.includes(5));
  assert.equal(checkWinner({ ...newGame(), dead: { 2: "Bị treo cổ" } }, { 1: "lonewolf", 2: "villager" }), LONE_WOLF_WIN);
  assert.equal(checkWinner({ ...newGame(), dead: { 2: "Bị treo cổ" } }, { 1: "vampire", 2: "villager" }), VAMPIRE_WIN);
}

{
  const roles: Roles = { 1: "wolf", 2: "seer", 3: "villager", 4: "cupid", 5: "villager" };
  const game: GameState = { ...newGame(), cupidFaction: true, lovers: [2, 3] };
  const version = { gameNo: 1, publicRevision: 3 };
  const noWolves = kill(kill(game, roles, 4, "Bị Sói cắn").g, roles, 1, "Bị treo cổ").g;
  assert.equal(checkWinner(noWolves, roles), null, "Cupid's team can still contest the village");
  const final = kill(noWolves, roles, 5, "Bị treo cổ").g;
  assert.equal(checkWinner(final, roles), CUPID_WIN);
  const recap = buildRecap(final, roles, names(roles), undefined, CUPID_WIN, version);
  assert.equal(recap.winner.faction, "cupid");
  assert.deepEqual(recap.winner.seats, [2, 3, 4], "Cupid wins with the partners even after death");
  assert.equal(recap.roster[1].finalRoleId, "seer", "Cupid affiliation preserves the original ability");
  const broken = kill(game, roles, 2, "Bị Sói cắn");
  assert.deepEqual(broken.died, [2, 3]);
  assert.equal(resolvePlayerRole(roles, broken.g, 4), "villager");
  const village = kill(broken.g, roles, 1, "Bị treo cổ").g;
  const label = checkWinner(village, roles);
  assert.equal(label, "🧑‍🌾 Phe Dân làng thắng!");
  assert.deepEqual(buildRecap(village, roles, names(roles), undefined, label, version).winner.seats, [4, 5]);
}

{
  const roles: Roles = { 1: "wolf", 2: "guard", 3: "witch", 4: "cursed", 5: "villager" };
  const game = newGame();
  const draft = initManualNightDraft(game, roles, 1);
  draft.tonight = { ...draft.tonight, wolf: 4, guard: 4, save: true };
  draft.notes.wolf = "PRIVATE FREE FORM";
  const protectedNight = commitManualNight(game, roles, draft, names(roles), 0);
  assert.ok(protectedNight.facts);
  assert.ok(protectedNight.facts.some((f) => f.kind === "nightAction" && f.action === "save"));
  assert.deepEqual(protectedNight.facts.filter((f) => f.kind === "nightOutcome"), [{ kind: "nightOutcome", outcome: "guarded", seat: 4 }]);
  draft.tonight.guard = null;
  const savedNight = commitManualNight(game, roles, draft, names(roles), 0);
  assert.deepEqual(savedNight.facts?.filter((f) => f.kind === "nightOutcome"), [{ kind: "nightOutcome", outcome: "saved", seat: 4 }]);
  draft.tonight.save = false;
  const conversion = commitManualNight(game, roles, draft, names(roles), 0);
  assert.ok(conversion.game && conversion.facts);
  assert.deepEqual(conversion.facts.filter((f) => f.kind === "nightOutcome"), [{ kind: "nightOutcome", outcome: "converted", seat: 4 }]);
  const start: CommittedStory = { beats: [], partial: false };
  const story = recordStory(start, game.phase, conversion.facts);
  const version = { gameNo: 1, publicRevision: 3, publishedAt: 120 };
  const recap = buildRecap(conversion.game, roles, names(roles), story, "🐺 Phe Ma Sói thắng!", version);
  const player = recap.roster.find((p) => p.seat === 4);
  assert.equal(player?.initialRoleId, "cursed");
  assert.equal(player?.initialFactionId, "village");
  assert.equal(player?.finalRoleId, "wolf");
  assert.equal(player?.finalFactionId, "wolf");
  assert.deepEqual(recap.winner.seats, [1, 4]);
  assert.deepEqual(recap.events.map((event) => event.id), recap.events.map((_, i) => `1:${i + 1}`));
  assert.doesNotMatch(JSON.stringify(recap), /PRIVATE FREE FORM/);
  assert.equal(recap.coverage, "complete");
  assert.equal(buildRecap(game, roles, names(roles), undefined, recap.winner.label, version).coverage, "partial");
}

// A01: Sói cắn A, Bảo vệ bảo vệ A -> A sống, không thông báo cắn
{
  const roles: Roles = { 1: "wolf", 2: "guard", 3: "villager", 4: "villager", 5: "seer" };
  const seatNames = names(roles);
  const game = newGame();
  let draft = initManualNightDraft(game, roles, 1);

  const gRes = recordManualAction(game, roles, draft, { stepId: "guard", mode: "record", target: 3 });
  assert.ok(gRes.draft);
  draft = gRes.draft;

  const wRes = recordManualAction(game, roles, draft, { stepId: "wolf", mode: "record", target: 3 });
  assert.ok(wRes.draft);
  draft = wRes.draft;

  const preview = previewManualNight(game, roles, draft);
  assert.deepEqual(preview.died, []);
  assert.equal(game.guardLast, null, "Preview must not mutate committed state");
  assert.equal(game.phase.kind, "night");

  const committed = commitManualNight(game, roles, draft, seatNames, 0);
  assert.ok(committed.game && committed.publicState);
  assert.deepEqual(committed.publicState.deadSeats, []);
  assert.equal(committed.publicState.phase.kind, "day");
  assert.equal(committed.publicState.announcement?.kind, "night");
  if (committed.publicState.announcement?.kind === "night") {
    assert.deepEqual(committed.publicState.announcement.deadSeats, []);
  }
  assert.equal(committed.game.guardLast, 3);
}

// A02 & A04: Phù thủy cứu A (không tiêu bình khi preview, chỉ tiêu 1 lần khi commit), đầu độc B
{
  const roles: Roles = { 1: "wolf", 2: "witch", 3: "villager", 4: "villager", 5: "villager" };
  const seatNames = names(roles);
  const game = newGame();
  let draft = initManualNightDraft(game, roles, 1);

  draft = recordManualAction(game, roles, draft, { stepId: "wolf", mode: "record", target: 3 }).draft!;
  draft = recordManualAction(game, roles, draft, { stepId: "witch", mode: "record", save: true, poison: 4 }).draft!;

  const p1 = previewManualNight(game, roles, draft);
  const p2 = previewManualNight(game, roles, draft);
  assert.deepEqual(p1.died, [4]);
  assert.deepEqual(p2.died, [4]);
  assert.equal(game.witchSaveUsed, false, "Preview must not consume witch save potion");
  assert.equal(game.witchPoisonUsed, false, "Preview must not consume witch poison potion");
  assert.equal(game.log.length, 0, "Preview must not write official log");

  const committed = commitManualNight(game, roles, draft, seatNames, 0);
  assert.ok(committed.game && committed.publicState);
  assert.equal(committed.game.witchSaveUsed, true);
  assert.equal(committed.game.witchPoisonUsed, true);
  assert.deepEqual(committed.publicState.deadSeats, [4]);
  assert.equal(committed.game.dead["4"], "Bị Phù thủy đầu độc");

  // Allowlist check: publicState must never contain cause of death, log, notes, or secret fields
  const rawPub = JSON.stringify(committed.publicState);
  assert.ok(!rawPub.includes("Phù thủy"), "Public state must not leak cause or killer role");
  assert.ok(!rawPub.includes("Bị"), "Public state must not leak death cause");
  assert.deepEqual(
    Object.keys(committed.publicState).sort(),
    ["announcement", "deadSeats", "gameNo", "pendingHunter", "phase", "publicRevision", "status"],
  );
}

// A05 & A06: Sửa mục tiêu sau preview làm hết hiệu lực preview cũ
{
  const roles: Roles = { 1: "wolf", 2: "villager", 3: "villager", 4: "seer" };
  const game = newGame();
  let draft = initManualNightDraft(game, roles, 1);
  draft = recordManualAction(game, roles, draft, { stepId: "wolf", mode: "record", target: 2 }).draft!;
  draft.previewedRevision = draft.revision;
  const p1 = previewManualNight(game, roles, draft);
  assert.deepEqual(p1.died, [2]);

  const edited = recordManualAction(game, roles, draft, { stepId: "wolf", mode: "record", target: 3 });
  assert.ok(edited.draft);
  assert.equal(edited.draft.previewedRevision, null, "Editing draft must invalidate prior preview");
  assert.ok(edited.draft.revision > draft.revision);
  const p2 = previewManualNight(game, roles, edited.draft);
  assert.deepEqual(p2.died, [3]);
}

// A07: Cupid, Bán Sói, Sói nguyền, Già làng, Sói con
{
  const roles: Roles = { 1: "alphawolf", 2: "cupid", 3: "cursed", 4: "elder", 5: "wolfcub", 6: "villager", 7: "villager" };
  const seatNames = names(roles);
  const game = newGame();
  let draft = initManualNightDraft(game, roles, 1);

  // Cupid pairs 3 and 6 in draft (must NOT mutate game.lovers before publish)
  draft = recordManualAction(game, roles, draft, { stepId: "cupid", mode: "record", target: 3, target2: 6 }).draft!;
  assert.equal(game.lovers, null);

  // Alpha wolf curses 3 (cursed) -> 3 converts, does not die, and myRole before publish is still "cursed"
  draft = recordManualAction(game, roles, draft, { stepId: "wolf", mode: "record", target: 3, curse: true }).draft!;
  assert.equal(resolvePlayerRole(roles, game, 3), "cursed", "Player must not see conversion before publish");

  const preview = previewManualNight(game, roles, draft);
  assert.deepEqual(preview.died, []);
  assert.deepEqual(preview.converted, [3]);

  const committed = commitManualNight(game, roles, draft, seatNames, 0);
  assert.ok(committed.game && committed.publicState);
  assert.deepEqual(committed.game.lovers, [3, 6]);
  assert.equal(resolvePlayerRole(roles, committed.game, 3), "wolf", "Conversion visible to player only after publish");
  assert.ok(!JSON.stringify(committed.publicState).includes("converted"));
}

// A08 & A09: Thợ săn chết chặn chuyển đêm & winner; Treo cổ Kẻ khờ / Hoàng tử / Kẻ chán đời
{
  const roles: Roles = { 1: "wolf", 2: "hunter", 3: "idiot", 4: "tanner", 5: "villager" };
  const seatNames = names(roles);
  const game = newGame();
  let draft = initManualNightDraft(game, roles, 1);
  draft = recordManualAction(game, roles, draft, { stepId: "wolf", mode: "record", target: 2 }).draft!;

  const nightCommit = commitManualNight(game, roles, draft, seatNames, 0);
  assert.ok(nightCommit.game && nightCommit.publicState);
  assert.equal(nightCommit.game.pendingHunter, true);
  assert.equal(nightCommit.game.winner, null, "Winner must wait for Hunter shot");
  assert.equal(nightCommit.publicState.pendingHunter, false);

  // Day vote blocked while pendingHunter is true
  const blockedDay = commitManualDay(nightCommit.game, roles, 3, seatNames, 1, nightCommit.publicState.publicRevision);
  assert.ok(blockedDay.error);

  // Hunter shoots wolf (seat 1) -> Village wins!
  const hunterDone = commitManualHunter(nightCommit.game, roles, 1, seatNames, 1, nightCommit.publicState.publicRevision);
  assert.ok(hunterDone.game && hunterDone.publicState);
  assert.equal(hunterDone.game.pendingHunter, false);
  assert.equal(hunterDone.game.winner, "🧑‍🌾 Phe Dân làng thắng!");
  assert.equal(hunterDone.publicState.status, "playing");
  assert.deepEqual(hunterDone.publicState.announcement, { kind: "deaths", deadSeats: [1] });

  // Idiot & Tanner hang rules
  const dayGame = { ...newGame(), phase: { kind: "day" as const, n: 1 } };
  const idiotHang = commitManualDay(dayGame, roles, 3, seatNames, 1, 0);
  assert.ok(idiotHang.game && idiotHang.publicState);
  assert.deepEqual(idiotHang.publicState.deadSeats, []);
  assert.deepEqual(idiotHang.game.revealed, [3]);

  const tannerHang = commitManualDay(dayGame, roles, 4, seatNames, 1, 0);
  assert.ok(tannerHang.game && tannerHang.publicState);
  assert.equal(tannerHang.publicState.status, "playing");
  assert.match(tannerHang.game.winner ?? "", /Kẻ chán đời thắng/);
}

{
  const game = { ...newGame(), phase: { kind: "day" as const, n: 2 }, revealed: [3], dead: { 5: "test" } };
  const roles: Roles = { 1: "wolf", 2: "villager", 3: "idiot", 4: "prince", 5: "hunter" };
  assert.deepEqual(dayVoters(game, roles), [1, 2, 4]);
  const tally = (votes: Record<string, number>, abstentions: number | null = null, complete = true) =>
    ({ kind: "tally" as const, votes, abstentions, complete });
  for (const invalid of [tally({ 2: -1 }), tally({ 2: 1.5 }), tally({ 2: 3 }, 1), tally({ 5: 1 }), tally({ "02": 1 }), tally({ 2: Infinity })]) {
    assert.equal(parseDayDecision(game, roles, invalid), null);
  }
  assert.equal(parseDayDecision(game, roles, { kind: "direct", seat: 5 }), null);
  assert.deepEqual(parseDayDecision(game, roles, tally({ 2: 0 })), tally({ 2: 0 }));
  assert.deepEqual(resolveDayDecision(game, roles, tally({ 2: 2 }, 1)), { seat: 2 });
  assert.match(JSON.stringify(resolveDayDecision(game, roles, tally({ 2: 1, 4: 1 }))), /Hòa phiếu.*2, 4/);
  assert.ok("error" in resolveDayDecision(game, roles, tally({ 2: 0 })));
  assert.ok("error" in resolveDayDecision(game, roles, tally({ 2: 2 }, 0, false)));
  assert.ok("error" in resolveDayDecision(game, { ...roles, 4: "mayor" }, tally({ 2: 2 })));
  const original = structuredClone(game);
  const prince = reviewDayAction("day", game, roles, 4, names(roles), 1, 10);
  assert.deepEqual(prince.review?.revealed, [4]);
  assert.deepEqual(prince.review?.deaths, []);
  assert.deepEqual(prince.game?.log, game.log);
  const skip = reviewDayAction("day", game, roles, null, names(roles), 1, 10);
  assert.deepEqual(skip.review?.deaths, []);
  assert.ok(skip.game?.dayVoteDone);
  assert.deepEqual(game, original, "Preview does not change committed state");
}

{
  const roles: Roles = { 1: "tanner", 2: "hunter", 3: "wolf", 4: "villager", 5: "seer" };
  const game = { ...newGame(), phase: { kind: "day" as const, n: 1 }, lovers: [1, 2] as [number, number] };
  const day = reviewDayAction("day", game, roles, 1, names(roles), 1, 0);
  assert.ok(day.game?.pendingHunter && day.review);
  assert.deepEqual(day.review.deaths.sort(), [1, 2]);
  assert.equal(day.review.causes["2"], "Chết theo người yêu");
  assert.equal(day.game.winner, null);
  assert.equal(day.review.winner, null);
  assert.ok(startManualNextNight(day.game, roles, 1, 1).error);
  const hunter = reviewDayAction("hunter", day.game, roles, 3, names(roles), 1, 1);
  assert.deepEqual(hunter.review?.deaths, [3]);
  assert.match(hunter.game?.winner ?? "", /Kẻ chán đời thắng/, "The Tanner retains precedence even if the Hunter eliminates the last wolf");
  assert.equal(hunter.publicState?.status, "playing");
  assert.deepEqual(hunter.publicState?.announcement, { kind: "deaths", deadSeats: [3] });
}

// Start next night & A16: Override requires reason and preserves invariants (lovers + hunter)
{
  const roles: Roles = { 1: "wolf", 2: "hunter", 3: "villager", 4: "villager", 5: "villager" };
  const seatNames = names(roles);
  let game = { ...newGame(), phase: { kind: "day" as const, n: 1 }, dayVoteDone: true, lovers: [2, 3] as [number, number] };

  const nextNight = startManualNextNight(game, roles, 1, 1);
  assert.ok(nextNight.game && nextNight.draft && nextNight.publicState);
  assert.equal(nextNight.game.phase.kind, "night");
  assert.equal(nextNight.game.phase.n, 2);

  // Empty reason rejected
  const badOverride = applyManualOverride(nextNight.game, roles, { kind: "kill", seat: 3, reason: "   " }, seatNames, 1, 2);
  assert.ok(badOverride.error);

  // Kill seat 3 -> lover seat 2 (Hunter) also dies and sets pendingHunter!
  const goodOverride = applyManualOverride(nextNight.game, roles, { kind: "kill", seat: 3, reason: "Vi phạm luật" }, seatNames, 1, 2);
  assert.ok(goodOverride.game && goodOverride.publicState);
  assert.deepEqual(goodOverride.publicState.deadSeats, [2, 3]);
  assert.equal(goodOverride.game.pendingHunter, true);
}

// Guard consecutive night check
{
  const roles: Roles = { 1: "wolf", 2: "guard", 3: "villager", 4: "villager" };
  const game = { ...newGame(), phase: { kind: "night" as const, n: 2 }, guardLast: 3 };
  const draft = initManualNightDraft(game, roles, 1);
  const badGuard = recordManualAction(game, roles, draft, { stepId: "guard", mode: "record", target: 3 });
  assert.ok(badGuard.error);
}

// toPublicGameState never exposes draft or secret fields
{
  const game = { ...newGame(), notes: { secret: "wolf is 1" }, guardLast: 2, witchSaveUsed: true };
  const pub = toPublicGameState(game, 1, 1, null);
  assert.equal("notes" in pub, false);
  assert.equal("guardLast" in pub, false);
  assert.equal("witchSaveUsed" in pub, false);
}

console.log("PASS manual mode unit tests: A01-A09, A16, allowlist projection, and invariants");
