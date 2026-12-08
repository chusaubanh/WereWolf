import assert from "node:assert/strict";
import { newGame, type Roles } from "../lib/game.ts";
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
} from "../lib/manual.ts";

const names = (roles: Roles) =>
  Object.fromEntries(Object.keys(roles).map((s) => [s, `Người ${s}`]));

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
  assert.equal(nightCommit.publicState.pendingHunter, true);

  // Day vote blocked while pendingHunter is true
  const blockedDay = commitManualDay(nightCommit.game, roles, 3, seatNames, 1, nightCommit.publicState.publicRevision);
  assert.ok(blockedDay.error);

  // Hunter shoots wolf (seat 1) -> Village wins!
  const hunterDone = commitManualHunter(nightCommit.game, roles, 1, seatNames, 1, nightCommit.publicState.publicRevision);
  assert.ok(hunterDone.game && hunterDone.publicState);
  assert.equal(hunterDone.game.pendingHunter, false);
  assert.equal(hunterDone.publicState.status, "finished");
  assert.equal(hunterDone.publicState.announcement?.kind, "win");

  // Idiot & Tanner hang rules
  const dayGame = { ...newGame(), phase: { kind: "day" as const, n: 1 } };
  const idiotHang = commitManualDay(dayGame, roles, 3, seatNames, 1, 0);
  assert.ok(idiotHang.game && idiotHang.publicState);
  assert.deepEqual(idiotHang.publicState.deadSeats, []);
  assert.deepEqual(idiotHang.game.revealed, [3]);

  const tannerHang = commitManualDay(dayGame, roles, 4, seatNames, 1, 0);
  assert.ok(tannerHang.game && tannerHang.publicState);
  assert.equal(tannerHang.publicState.status, "finished");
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
