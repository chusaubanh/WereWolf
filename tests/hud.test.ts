import assert from "node:assert/strict";
import { shouldAcceptPublicSnapshot, toHostHudState, toPlayerHudState } from "../lib/hud.ts";
import type { PublicGameState } from "../lib/manual.ts";

const makePub = (gameNo: number, publicRevision: number, overrides: Partial<PublicGameState> = {}): PublicGameState => ({
  gameNo,
  publicRevision,
  phase: { kind: "night", n: 1 },
  status: "playing",
  deadSeats: [],
  announcement: null,
  pendingHunter: false,
  ...overrides,
});

// HUD-08 & HUD-11: Player state maps lobby, night, day, dead, finished accurately
{
  const lobby = toPlayerHudState({ status: "lobby", gameNo: 0, mySeat: 1 });
  assert.equal(lobby.phase, "lobby");
  assert.equal(lobby.myStatus, undefined);

  const nightAlive = toPlayerHudState({
    status: "dealt",
    gameNo: 1,
    mySeat: 2,
    publicState: makePub(1, 0, { phase: { kind: "night", n: 1 }, deadSeats: [3] }),
  });
  assert.equal(nightAlive.phase, "night");
  assert.equal(nightAlive.round, 1);
  assert.equal(nightAlive.myStatus, "alive");

  const deadNextNight = toPlayerHudState({
    status: "dealt",
    gameNo: 1,
    mySeat: 3,
    publicState: makePub(1, 3, { phase: { kind: "night", n: 2 }, deadSeats: [3] }),
  });
  assert.equal(deadNextNight.phase, "night");
  assert.equal(deadNextNight.round, 2);
  assert.equal(deadNextNight.myStatus, "dead");

  const finished = toPlayerHudState({
    status: "dealt",
    gameNo: 1,
    mySeat: 2,
    publicState: makePub(1, 4, { status: "finished", phase: { kind: "day", n: 2 } }),
  });
  assert.equal(finished.phase, "finished");
  assert.equal(finished.myStatus, "alive");
}

// HUD-10: Out-of-order response with lower gameNo or lower publicRevision is rejected
{
  const current = { gameNo: 2, publicState: makePub(2, 5, { deadSeats: [4] }) };
  assert.equal(
    shouldAcceptPublicSnapshot(current, { gameNo: 2, publicState: makePub(2, 4, { deadSeats: [] }) }),
    false,
    "Stale publicRevision must not resurrect dead player",
  );
  assert.equal(
    shouldAcceptPublicSnapshot(current, { gameNo: 1, publicState: makePub(1, 99) }),
    false,
    "Older gameNo must be rejected",
  );
  assert.equal(
    shouldAcceptPublicSnapshot(current, { gameNo: 2, publicState: makePub(2, 5, { deadSeats: [4] }) }),
    true,
  );
  assert.equal(
    shouldAcceptPublicSnapshot(current, { gameNo: 3, publicState: makePub(3, 0) }),
    true,
  );
}

// Host HUD state uses published counts, not unpublished draft
{
  const host = toHostHudState({
    status: "dealt",
    gameNo: 1,
    seatCount: 8,
    seatedCount: 8,
    publicState: makePub(1, 2, { phase: { kind: "day", n: 1 }, deadSeats: [1, 5] }),
  });
  assert.equal(host.phase, "day");
  assert.equal(host.aliveCount, 6);
  assert.equal(host.deadCount, 2);
}

console.log("PASS hud tests: phase mapping, dead overlay, host counts, and monotonic snapshot guard");
assert.equal(shouldAcceptPublicSnapshot({ gameNo: 1, status: "lobby" }, { gameNo: 1, status: "dealt", publicState: makePub(1, 5) }), false);
assert.equal(shouldAcceptPublicSnapshot({ gameNo: 1, status: "lobby" }, { gameNo: 2, status: "dealt", publicState: makePub(2, 0) }), true);
