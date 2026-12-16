import assert from "node:assert/strict";
import { chronicleStatistics, isPublishedChronicle } from "../lib/chronicle.ts";
import { randomUUID } from "node:crypto";
import { base as defaultBase, prepareDeck } from "./helpers.mjs";

const base = process.argv[2]?.replace(/\/+$/, "") ?? defaultBase;
let ready = false;
for (let i = 0; i < 45 && !ready; i++) {
  try { await fetch(`${base}/api/room?code=TEST`, { signal: AbortSignal.timeout(5_000) }); ready = true; }
  catch { await new Promise((resolve) => setTimeout(resolve, 1000)); }
}
assert.ok(ready, `Server did not respond at ${base}`);

async function call(method, token, body, query = "") {
  const response = await fetch(`${base}/api/room${query}`, {
    method,
    headers: { "content-type": "application/json", "x-token": token },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  delete data.realtime; // managed backends add a ticket that changes on every read
  return { status: response.status, cache: response.headers.get("cache-control"), data };
}

async function fixture(seatCount = 8) {
  const result = await call("POST", "", { action: "create", seatCount });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  const { code, hostToken } = result.data;
  const send = (token, action, fields = {}) => call("POST", token, { action, code, ...fields });
  const read = (token) => call("GET", token, undefined, `?code=${code}&game=1`);
  return {
    code, hostToken, send, read,
    async prepare(composition, mode) {
      return prepareDeck(async (action, fields) => {
        const result = await send(hostToken, action, fields);
        assert.equal(result.status, 200, JSON.stringify(result.data));
        return result.data;
      }, (await read(hostToken)).data.room, composition, mode);
    },
  };
}

assert.equal((await call("POST", "", null)).status, 400);
const { send, read, hostToken, prepare } = await fixture();
const players = Array.from({ length: 9 }, (_, i) => ({ token: randomUUID(), seat: i < 3 ? 1 : i - 1 }));
const seated = await Promise.all(players.map(({ token, seat }, i) => send(token, "seat", { seat, name: `Người ${i}` })));
assert.equal(seated.filter(({ status }) => status === 200).length, 7);
assert.equal(seated.filter(({ status }) => status === 409).length, 2);

const moving = players[8].token;
assert.ok((await Promise.all([
  send(moving, "seat", { seat: 8, name: "Đổi ghế" }),
  send(moving, "seat", { seat: 7, name: "Đổi tên" }),
])).some(({ status }) => status === 200));
const lobby = (await read(hostToken)).data;
assert.equal(Object.keys(lobby.seats).length, 7, "One device cannot occupy two seats");
assert.equal((await send(hostToken, "updateDeck", { gameNo: 0, deckRevision: 0, config: { composition: { wolf: 1.5, villager: 6 }, mode: "manual", discussionMinutes: 3 } })).status, 400);
assert.equal((await send(hostToken, "deal", { gameNo: 0 })).status, 409);
assert.equal((await send(moving, "deal", {})).status, 403);

const composition = { wolf: 2, seer: 1, guard: 1, witch: 1, villager: 2 };
const reviewed = await prepare(composition);
const deals = await Promise.all([1, 2].map(() => send(hostToken, "deal", reviewed)));
assert.deepEqual(deals.map(({ status }) => status).sort(), [200, 200]);
assert.equal(deals.filter(({ data }) => data.idempotent).length, 1);
assert.equal(deals[0].data.gameId, deals[1].data.gameId);
assert.equal(deals[0].data.startedAt, deals[1].data.startedAt);
assert.match(deals[0].data.gameId, /^[0-9a-f-]{36}$/);
const host = (await read(hostToken)).data;
assert.equal(host.room.gameNo, 1);
assert.equal(host.gameRevision, 0);
assert.ok(host.game);
assert.equal("hostToken" in host.room || "seats" in host.room || "game" in host.room, false);
for (const person of players) {
  const { data, cache } = await read(person.token);
  assert.equal(cache, "no-store");
  assert.equal(data.myRole, host.room.roles[String(data.mySeat)] ?? null);
  assert.equal("room" in data || "roles" in data || "game" in data || "hostToken" in data, false);
  assert.ok(Object.values(data.seats).every((name) => typeof name === "string"));
}
assert.equal((await send(randomUUID(), "seat", { seat: 8, name: "Muộn" })).status, 409);
assert.equal((await send(hostToken, "config", { seatCount: 10 })).status, 409);
assert.equal((await send(hostToken, "saveGame", { gameNo: 1, gameRevision: 0, game: null })).status, 409);
const game = { ...host.game, phase: { kind: "day", n: 1 }, dayVoteDone: true };
assert.equal((await send(hostToken, "saveGame", { gameNo: 1, gameRevision: 0, game })).status, 409);
const night = { gameNo: 1, gameRevision: 0, draftRevision: host.manualDraft.revision };
assert.equal((await send(hostToken, "manualPreviewNight", night)).status, 200);
assert.equal((await send(hostToken, "manualPublishNight", { ...night, opId: randomUUID() })).status, 200);
const day = { gameNo: 1, gameRevision: 1 };
const atDawn = (await read(moving)).data;
const wolfSeats = Object.keys(host.room.roles).filter((seat) => host.room.roles[seat] === "wolf").map(Number);
const [wolf, otherWolf] = wolfSeats;
const save = (decision, draftRevision = 0) => send(hostToken, "manualSaveDay", { ...day, decision, draftRevision });
const tally = (votes, abstentions = null, complete = true) => ({ kind: "tally", votes, abstentions, complete });
assert.equal((await send(moving, "manualSaveDay", { ...day, draftRevision: 0 })).status, 403);
assert.equal((await send("", "manualPreviewDay", { ...day, draftRevision: 0 })).status, 403);
assert.equal((await send(hostToken, "manualPublishDay", { ...day, seat: wolf })).status, 409);
for (const decision of [{ kind: "direct", seat: 99 }, tally({ [wolf]: -1 }), tally({ [wolf]: 1.5 }), tally({ [wolf]: 7 }, 1)]) {
  assert.equal((await save(decision)).status, 400);
}
const draftRace = await Promise.all([save(tally({ [wolf]: 2, [otherWolf]: 2 })), save(tally({ [wolf]: 2, [otherWolf]: 2 }))]);
assert.deepEqual(draftRace.map(({ status }) => status).sort(), [200, 409]);
const tied = await send(hostToken, "manualPreviewDay", { ...day, draftRevision: 1 });
assert.equal(tied.status, 409);
assert.match(tied.data.error, /Hòa phiếu/);
assert.equal((await save(tally({ [wolf]: 3 }, 2), 1)).status, 200);
const before = (await read(hostToken)).data;
const reviewFields = { ...day, draftRevision: 2 };
const first = await send(hostToken, "manualPreviewDay", reviewFields);
const second = await send(hostToken, "manualPreviewDay", reviewFields);
assert.equal(first.status, 200);
assert.deepEqual(second.data, first.data);
assert.deepEqual(first.data.review.deaths, [wolf]);
const reviewedHost = (await read(hostToken)).data;
assert.deepEqual(reviewedHost, { ...before, serverNow: reviewedHost.serverNow }, "Preview leaves storage untouched");
assert.deepEqual((await read(moving)).data, atDawn, "Private draft and preview leave player payload identical");
assert.equal((await save({ kind: "direct", seat: wolf }, 2)).status, 200);
const old = first.data.review.reference;
assert.equal((await send(hostToken, "manualPublishDay", { ...reviewFields, draftRevision: 3, opId: old, reference: old })).status, 409);
const updated = await send(hostToken, "manualPreviewDay", { ...day, draftRevision: 3 });
const { reference } = updated.data.review;
const publish = { ...day, draftRevision: 3, reference, opId: reference };
const publications = await Promise.all([1, 2].map(() => send(hostToken, "manualPublishDay", publish)));
assert.deepEqual(publications.map(({ status }) => status), [200, 200]);
assert.equal(publications.filter(({ data }) => data.idempotent).length, 1);
const after = (await read(hostToken)).data;
assert.equal(after.game.dayVoteDone, true);
assert.equal(after.gameRevision, 2);
assert.equal(after.game.log.filter(({ text }) => text.startsWith("🗳️ Treo cổ")).length, 1);
assert.equal(after.dayDraft, undefined);
const publicDay = (await read(moving)).data;
assert.deepEqual(publicDay.publicState.announcement, { kind: "deaths", deadSeats: [wolf] });
assert.equal(publicDay.publicState.publicRevision, atDawn.publicState.publicRevision + 1);
assert.equal(JSON.stringify(publicDay).includes("Bị treo cổ"), false);
assert.equal((await send(hostToken, "manualOverride", { gameNo: 1, gameRevision: 2, override: { kind: "revive", seat: wolf, reason: "test" } })).status, 409);
const next = await send(hostToken, "manualStartNight", { gameNo: 1, gameRevision: 2, opId: randomUUID() });
assert.equal(next.status, 200);
assert.deepEqual(next.data.game.phase, { kind: "night", n: 2 });
assert.equal((await send(hostToken, "manualPublishDay", publish)).data.idempotent, true);
assert.equal((await send(hostToken, "reset", { gameNo: 1 })).status, 200);
assert.equal((await read(moving)).data.myRole, null);
assert.equal((await send(hostToken, "deal", await prepare(composition))).status, 200);
assert.equal((await send(hostToken, "saveGame", { gameNo: 1, gameRevision: 1, game })).status, 409);
assert.equal((await send(hostToken, "reset", { gameNo: 1 })).status, 409);
assert.equal((await read(hostToken)).data.game.phase.kind, "night");

const race = await fixture(8);
for (const [i, person] of players.slice(0, 5).entries()) {
  assert.equal((await race.send(person.token, "seat", { seat: i + 1, name: `Ghế ${i + 1}` })).status, 200);
}
const raceReview = await race.prepare({ wolf: 1, villager: 4 });
const [deal, join] = await Promise.all([
  race.send(race.hostToken, "deal", raceReview),
  race.send(randomUUID(), "seat", { seat: 6, name: "Vào cùng lúc" }),
]);
assert.ok((deal.status === 200) !== (join.status === 200), "A concurrent arrival either joins before deal or gets locked out");
const afterRace = (await race.read(race.hostToken)).data;
if (afterRace.room.status === "dealt") assert.deepEqual(Object.keys(afterRace.seats), Object.keys(afterRace.room.roles));

const hunterRoom = await fixture(5);
const gm = (action, fields) => hunterRoom.send(hunterRoom.hostToken, action, { gameNo: 1, ...fields });
for (const [i, person] of players.slice(0, 5).entries()) {
  assert.equal((await hunterRoom.send(person.token, "seat", { seat: i + 1, name: `Ghế ${i + 1}` })).status, 200);
}
assert.equal((await gm("deal", await hunterRoom.prepare({ wolf: 1, hunter: 1, villager: 1, tanner: 1, cupid: 1 }))).status, 200);
const hunterHost = (await hunterRoom.read(hunterRoom.hostToken)).data;
const find = (id) => Number(Object.keys(hunterHost.room.roles).find((seat) => hunterHost.room.roles[seat] === id));
const pair = await gm("manualRecordAction", {
  gameRevision: 0, draftRevision: hunterHost.manualDraft.revision,
  input: { stepId: "cupid", mode: "record", target: find("tanner"), target2: find("hunter") },
});
assert.equal(pair.status, 200, JSON.stringify(pair.data));
const hunterNight = { gameRevision: 0, draftRevision: pair.data.draft.revision };
const readSeat = async (id) => (await hunterRoom.read(players[find(id) - 1].token)).data;
assert.equal((await gm("manualPreviewNight", hunterNight)).status, 200);
assert.equal((await readSeat("tanner")).partner, undefined);
assert.equal((await gm("manualPublishNight", hunterNight)).status, 200);
assert.deepEqual((await readSeat("tanner")).partner, { seat: find("hunter"), role: "hunter" });
assert.deepEqual((await readSeat("hunter")).partner, { seat: find("tanner"), role: "tanner" });
assert.equal((await readSeat("cupid")).myFaction, "cupid");
assert.equal((await readSeat("cupid")).partner, undefined);
assert.equal((await readSeat("wolf")).partner, undefined);
assert.equal((await hunterRoom.read(randomUUID())).data.partner, undefined);
assert.equal((await gm("manualSaveDay", { gameRevision: 1, draftRevision: 0, decision: { kind: "direct", seat: find("tanner") } })).status, 200);
const { data: { review: tanner } } = await gm("manualPreviewDay", { gameRevision: 1, draftRevision: 1 });
assert.equal(tanner.winner, null);
assert.equal(tanner.pendingHunter, true);
assert.equal((await gm("manualPublishDay", { gameRevision: 1, draftRevision: 1, opId: tanner.reference, reference: tanner.reference })).status, 200);
assert.equal((await readSeat("cupid")).myRole, "villager");
assert.equal((await readSeat("tanner")).partner, undefined);
assert.equal((await gm("manualStartNight", { gameRevision: 2 })).status, 400);
assert.equal((await gm("manualPublishFinish", { gameRevision: 2, opId: "finish" })).status, 409);
const shot = { gameRevision: 2, seat: find("wolf") };
assert.equal((await gm("manualResolveHunter", shot)).status, 409);
const { data: { review: hunter } } = await gm("manualPreviewHunter", shot);
assert.match(hunter.winner, /Kẻ chán đời thắng/);
assert.equal((await gm("manualResolveHunter", { ...shot, opId: hunter.reference, reference: hunter.reference })).status, 200);
const beforeFinish = (await hunterRoom.read(players[0].token)).data;
assert.equal(beforeFinish.publicState.status, "playing");
assert.equal(beforeFinish.finished, undefined);
assert.equal(beforeFinish.finishReview, undefined);
assert.equal((await hunterRoom.read(hunterRoom.hostToken)).data.finishReview.roster.length, 5);
assert.equal((await hunterRoom.read(hunterRoom.hostToken)).data.finishReview.publication, "preview");
assert.equal((await gm("manualStartNight", { gameRevision: 3 })).status, 400);
assert.equal((await hunterRoom.send("", "manualPublishFinish", { gameNo: 1, gameRevision: 3, opId: "finish" })).status, 403);
assert.equal((await gm("manualOverride", { gameRevision: 3, override: { kind: "note", reason: "SECRET HOST NOTE SAMPLE" } })).status, 200);
assert.equal((await gm("manualPublishFinish", { gameRevision: 3, opId: "stale" })).status, 409);
const ending = { gameRevision: 4, opId: "finish" };
const finishRace = await Promise.all([gm("manualPublishFinish", ending), gm("manualPublishFinish", ending)]);
assert.equal(finishRace.filter((response) => response.data.idempotent).length, 1);
const [finish] = finishRace;
assert.equal(finish.status, 200);
assert.equal(finish.data.publicState.status, "finished");
assert.equal((await gm("manualPublishFinish", ending)).data.idempotent, true);
const snapshot = finish.data.finished;
assert.ok(isPublishedChronicle(snapshot));
assert.deepEqual(finishRace[0].data.finished, finishRace[1].data.finished);
assert.ok(snapshot.startedAt <= snapshot.publishedAt);
assert.deepEqual(snapshot.winner.seats, [find("tanner")]);
assert.equal(snapshot.roster.length, 5);
assert.equal(snapshot.roster.filter((p) => p.status === "dead").length, 3);
assert.equal(snapshot.events.some(({ fact }) => fact.kind === "lovers"), true);
assert.equal(snapshot.events.find(({ fact }) => fact.kind === "vote").fact.tally, undefined);
assert.doesNotMatch(JSON.stringify(snapshot), /SECRET HOST NOTE|gameRevision|hostToken|tonight/);
for (const player of players.slice(0, 5)) {
  const recap = await hunterRoom.read(player.token);
  assert.equal(recap.cache, "no-store");
  assert.deepEqual(recap.data.finished, snapshot);
}
assert.equal((await hunterRoom.read(randomUUID())).data.finished, undefined);
assert.equal((await hunterRoom.read("")).data.finished, undefined);
assert.equal((await hunterRoom.send(players[0].token, "rematch", { gameNo: 1, gameRevision: 5 })).status, 403);
const rematch = { gameRevision: 5, opId: "rematch" };
const resets = await Promise.all([gm("rematch", rematch), gm("rematch", rematch)]);
assert.deepEqual(resets.map(({ status }) => status), [200, 200]);
assert.equal(resets.filter(({ data }) => data.idempotent).length, 1);
const rematchLobby = (await hunterRoom.read(hunterRoom.hostToken)).data;
assert.equal(rematchLobby.room.code, hunterRoom.code);
assert.equal(rematchLobby.room.status, "lobby");
assert.deepEqual(rematchLobby.seats, hunterHost.seats);
assert.deepEqual(rematchLobby.room.lastSettings.composition, { wolf: 1, hunter: 1, villager: 1, tanner: 1, cupid: 1 });
assert.equal(rematchLobby.game, null);
assert.equal(rematchLobby.finished, undefined);
assert.equal((await gm("manualPublishFinish", ending)).status, 409);
assert.equal((await hunterRoom.send(players[0].token, "seat", { gameNo: 0, seat: 1, name: "Stale" })).status, 409);
const newPlayer = randomUUID();
assert.equal((await hunterRoom.send(players[4].token, "leave", { gameNo: 1 })).status, 200);
assert.equal((await gm("reviewDeck", { deckRevision: rematchLobby.room.lobbyDeck.deckRevision,
  rosterRevision: (await hunterRoom.read(hunterRoom.hostToken)).data.room.lobbyDeck.rosterRevision, acknowledgeWarnings: true })).status, 400);
assert.equal((await hunterRoom.send(newPlayer, "seat", { gameNo: 1, seat: 5, name: "New player" })).status, 200);
assert.equal((await hunterRoom.read(newPlayer)).data.finished, undefined);
const newDeal = await gm("deal", await hunterRoom.prepare(rematchLobby.room.lastSettings.composition));
assert.equal(newDeal.status, 200);
assert.notEqual(newDeal.data.gameId, snapshot.gameId);
const secondGame = (await hunterRoom.read(hunterRoom.hostToken)).data;
assert.equal(secondGame.room.gameNo, 2);
assert.equal(secondGame.game.winner, null);
assert.deepEqual(secondGame.game.dead, {});
assert.deepEqual(secondGame.game.log, []);
assert.equal((await hunterRoom.read(newPlayer)).data.finished, undefined);

const nightWin = await fixture(3);
const nightGm = (action, fields) => nightWin.send(nightWin.hostToken, action, { gameNo: 1, gameRevision: 0, ...fields });
for (const [i, person] of players.slice(0, 3).entries()) {
  assert.equal((await nightWin.send(person.token, "seat", { seat: i + 1, name: `Ghế ${i + 1}` })).status, 200);
}
assert.equal((await nightGm("deal", await nightWin.prepare({ wolf: 1, villager: 2 }))).status, 200);
const nightHost = (await nightWin.read(nightWin.hostToken)).data;
const victim = Number(Object.keys(nightHost.room.roles).find((id) => nightHost.room.roles[id] === "villager"));
const bite = await nightGm("manualRecordAction", { draftRevision: 0, input: { stepId: "wolf", mode: "record", target: victim } });
assert.equal(bite.status, 200, JSON.stringify(bite.data));
const nightFields = { draftRevision: bite.data.draft.revision };
assert.equal((await nightGm("manualPreviewNight", nightFields)).status, 200);
assert.equal((await nightGm("manualPublishNight", nightFields)).status, 200);
const dawnWinner = (await nightWin.read(players[0].token)).data;
assert.equal(dawnWinner.publicState.status, "playing");
assert.equal(dawnWinner.publicState.announcement.kind, "night");
assert.equal(dawnWinner.finished, undefined);
assert.equal((await nightWin.read(nightWin.hostToken)).data.finishReview.winner.faction, "wolf");
const publishedNight = await nightGm("manualPublishFinish", { gameRevision: 1, opId: "finish-night" });
assert.equal(publishedNight.status, 200, JSON.stringify(publishedNight.data));
assert.ok(isPublishedChronicle(publishedNight.data.finished));
assert.notEqual(publishedNight.data.finished.gameId, snapshot.gameId);
assert.equal(publishedNight.data.finished.events.some(({ fact }) => fact.kind === "death" && fact.seat === victim), true);

// Lifecycle evidence is written only with an accepted commit. Lycan's historical
// Seer verdict differs from their faction, and a revived player may die twice.
await testCommittedEvidence();

async function testCommittedEvidence() {
  const evidenceRoom = await fixture(6);
  const evidenceHost = () => evidenceRoom.read(evidenceRoom.hostToken).then(({ data }) => data);
  const evidenceSend = (action, fields) => evidenceRoom.send(evidenceRoom.hostToken, action, { gameNo: 1, ...fields });
  for (let seat = 1; seat <= 6; seat++) {
    assert.equal((await evidenceRoom.send(randomUUID(), "seat", { seat, name: `Fixture ${seat}` })).status, 200);
  }
  assert.equal((await evidenceSend("deal", await evidenceRoom.prepare({ wolf: 1, seer: 1, lycan: 1, troublemaker: 1, villager: 2 }))).status, 200);
  const origin = await evidenceHost();
  const findEvidenceSeat = (role) => Number(Object.keys(origin.room.roles).find((seat) => origin.room.roles[seat] === role));
  const lycan = findEvidenceSeat("lycan"), ordinary = findEvidenceSeat("villager"), wolf = findEvidenceSeat("wolf");
  const privateReason = "SYNTHETIC MODERATOR REASON";
  for (const [gameRevision, kind] of ["kill", "revive", "kill"].entries()) {
    const command = { gameRevision, opId: `override-${gameRevision}`, override: { kind, seat: ordinary, reason: privateReason } };
    assert.equal((await evidenceSend("manualPreviewOverride", command)).status, 200);
    const contender = gameRevision === 0 ? { ...command, opId: "competing-override" } : command;
    const writes = await Promise.all([evidenceSend("manualOverride", command), evidenceSend("manualOverride", contender)]);
    assert.deepEqual(writes.map(({ status }) => status).sort(), gameRevision === 0 ? [200, 409] : [200, 200]);
    assert.equal(writes.filter(({ data }) => data.idempotent).length, gameRevision === 0 ? 0 : 1);
  }
  const seerStep = (await evidenceHost()).nightConsole.steps.find(({ id }) => id === "seer").instance;
  let stalePreview;
  for (const command of [{ kind: "record", targets: [wolf] }, { kind: "record", targets: [lycan], reason: privateReason }, { kind: "acknowledge" }]) {
    const { manualDraft } = await evidenceHost();
    const recorded = await evidenceSend("manualConsole", { gameRevision: 3, draftRevision: manualDraft.revision, opId: randomUUID(), command: { ...command, instance: seerStep } });
    assert.equal(recorded.status, 200);
    if (command.targets?.[0] === wolf) {
      stalePreview = { gameRevision: 3, draftRevision: recorded.data.draft.revision, allowIncomplete: true };
      assert.equal((await evidenceSend("manualPreviewNight", stalePreview)).status, 200);
    }
  }
  assert.ok(stalePreview);
  assert.equal((await evidenceSend("manualPublishNight", { ...stalePreview, opId: "stale-evidence-night" })).status, 409);
  const troublemaker = (await evidenceHost()).nightConsole.steps.find(({ id }) => id === "troublemaker").instance;
  for (const kind of ["record", "acknowledge"]) {
    const { manualDraft } = await evidenceHost();
    assert.equal((await evidenceSend("manualConsole", { gameRevision: 3, draftRevision: manualDraft.revision, opId: randomUUID(),
      command: { kind, instance: troublemaker } })).status, 200);
  }
  const { manualDraft } = await evidenceHost();
  const nightCommit = { gameRevision: 3, draftRevision: manualDraft.revision, allowIncomplete: true, opId: "evidence-night" };
  assert.equal((await evidenceSend("manualPreviewNight", nightCommit)).status, 200);
  assert.equal((await evidenceSend("manualPreviewNight", nightCommit)).status, 200);
  assert.equal((await evidenceSend("manualPublishNight", nightCommit)).status, 200);
  assert.equal((await evidenceSend("manualPublishNight", nightCommit)).data.idempotent, true);
  for (const [index, target] of [null, wolf].entries()) {
    const day = { gameRevision: 4 + index, draftRevision: 0 };
    assert.equal((await evidenceSend("manualSaveDay", { ...day, decision: { kind: "direct", seat: target } })).status, 200);
    day.draftRevision++;
    const vote = (await evidenceSend("manualPreviewDay", day)).data.review;
    assert.equal((await evidenceSend("manualPublishDay", { ...day, reference: vote.reference, opId: vote.reference })).status, 200);
  }
  const evidenceFinish = await evidenceSend("manualPublishFinish", { gameRevision: 6, opId: "evidence-finish" });
  assert.equal(evidenceFinish.status, 200);
  const chronicle = evidenceFinish.data.finished;
  assert.ok(isPublishedChronicle(chronicle), JSON.stringify({ publication: chronicle.publication, events: chronicle.events }));
  assert.deepEqual(chronicle.events.filter(({ fact }) => fact.kind === "investigation").map(({ fact }) => fact),
    [{ kind: "investigation", check: "seer", seat: lycan, matched: true, holder: { seat: findEvidenceSeat("seer"), role: "seer" } }]);
  assert.equal(chronicle.roster.find(({ seat }) => seat === lycan).finalFactionId, "village");
  assert.deepEqual(chronicle.events.filter(({ fact }) => fact.seat === ordinary).map(({ fact }) => fact.kind), ["death", "revive", "death"]);
  assert.equal(chronicleStatistics(chronicle).deaths.count, 3);
  assert.equal(chronicle.stats.eliminated, 2);
  assert.deepEqual(chronicle.events.filter(({ fact }) => fact.kind === "vote").map(({ phase, fact }) => [phase.n, fact.voteIndex]), [[1, 1], [1, 2]]);
  assert.ok(!JSON.stringify(chronicle).includes(privateReason));
}

const deckRoom = await fixture(5);
const hostDeck = (action, fields = {}) => deckRoom.send(deckRoom.hostToken, action, { gameNo: 0, ...fields });
const deckConfig = { composition: { wolf: 1, villager: 4 }, mode: "manual", discussionMinutes: 3 };
assert.equal((await hostDeck("seat", { seat: 1, name: "Host" })).status, 403);
for (const [i, player] of players.slice(0, 5).entries()) {
  assert.equal((await deckRoom.send(player.token, "seat", { seat: i + 1, name: `Guest ${i + 1}` })).status, 200);
}
assert.equal((await deckRoom.send(players[0].token, "updateDeck", { gameNo: 0, deckRevision: 0, config: deckConfig })).status, 403);
assert.equal((await hostDeck("updateDeck", { deckRevision: 0, config: deckConfig, oversized: "x".repeat(5000) })).status, 413);
const edits = await Promise.all([
  hostDeck("updateDeck", { deckRevision: 0, config: deckConfig }),
  hostDeck("updateDeck", { deckRevision: 0, config: deckConfig }),
]);
assert.deepEqual(edits.map(({ status }) => status).sort(), [200, 409]);
const saved = edits.find(({ status }) => status === 200).data.deck;
assert.equal(saved.eligibleSeats, 5);
assert.equal(saved.deckRevision, 1);
assert.equal((await deckRoom.read(randomUUID())).data.lobbySettings, undefined);
assert.deepEqual((await deckRoom.read(players[0].token)).data.lobbySettings.config, {
  deckId: "classic", ruleset: "single-role", rulesVersion: 1, discussionMinutes: 3,
  plannedRoleCounts: deckConfig.composition,
});
assert.equal((await hostDeck("updateDeck", { deckRevision: 1, config: saved.config })).data.deck.deckRevision, 1);
assert.equal((await hostDeck("updateDeck", { deckRevision: 1, config: { ...saved.config, rulesVersion: 999 } })).status, 400);
assert.equal((await deckRoom.read(players[0].token)).data.lobbyDeck, undefined);
const revision = { deckRevision: saved.deckRevision, rosterRevision: saved.rosterRevision };
assert.equal((await hostDeck("reviewDeck", revision)).status, 409);
const firstReview = await hostDeck("reviewDeck", { ...revision, acknowledgeWarnings: true });
assert.equal(firstReview.status, 200);
assert.equal((await hostDeck("deal", { ...revision, opId: "wrong" })).status, 409);

// Replacing a seat occupant invalidates the review even though the number of seats stays the same.
await deckRoom.send(players[4].token, "leave", { gameNo: 0 });
await deckRoom.send(randomUUID(), "seat", { gameNo: 0, seat: 5, name: "Replacement" });
const renamedLobby = (await deckRoom.read(deckRoom.hostToken)).data.room.lobbyDeck;
assert.equal(renamedLobby.eligibleSeats, 5);
assert.deepEqual(renamedLobby.config, saved.config);
assert.equal((await hostDeck("deal", { ...revision, opId: firstReview.data.review.reference })).status, 409);
const newRosterReview = await hostDeck("reviewDeck", { ...revision, rosterRevision: renamedLobby.rosterRevision, acknowledgeWarnings: true });
assert.equal(newRosterReview.status, 200);
const guidedConfig = { ...deckConfig, mode: "guided", composition: { wolf: 1, mayor: 1, villager: 3 } };
assert.equal((await hostDeck("updateDeck", { deckRevision: 1, config: guidedConfig })).status, 400);
const freshDeal = { ...newRosterReview.data.review, opId: newRosterReview.data.review.reference };
assert.equal((await hostDeck("deal", freshDeal)).status, 200);
const dealtHost = (await deckRoom.read(deckRoom.hostToken)).data;
assert.equal(dealtHost.manualV2, true);
assert.equal(dealtHost.legacyGuided, undefined);
for (const action of ["guidedAnswer", "guidedNext"]) {
  const old = await deckRoom.send(players[0].token, action, { gameNo: 1, turn: 1 });
  assert.equal(old.status, 409);
  assert.equal(old.data.error, "Ván này dùng chế độ cũ, hãy tạo ván mới.");
}
assert.equal((await hostDeck("updateDeck", { gameNo: 1, deckRevision: 1, config: deckConfig })).status, 409);
assert.equal((await hostDeck("deal", freshDeal)).data.idempotent, true);
assert.deepEqual((await deckRoom.read(deckRoom.hostToken)).data.room.roles, dealtHost.room.roles);
const dealtPlayer = (await deckRoom.read(players[0].token)).data;
assert.equal(dealtPlayer.lobbySettings, undefined);
assert.equal(dealtPlayer.roles, undefined);

for (const ruleset of ["double-public-role", "double-secret-roles"]) {
  const doubleRoom = await fixture(7);
  const gm = (action, fields = {}) => doubleRoom.send(doubleRoom.hostToken, action, { gameNo: 0, ...fields });
  const tokens = Array.from({ length: 7 }, () => randomUUID());
  for (const [i, token] of tokens.entries()) {
    assert.equal((await doubleRoom.send(token, "seat", { seat: i + 1, name: `Seat ${i + 1}` })).status, 200);
  }
  const config = { schemaVersion: 2, deckId: "double-face", rulesVersion: 1, ruleset, mode: "manual", discussionMinutes: 3,
    composition: { seer: 1, hunter: 1, witch: 1, cupid: 1, guard: 1, elder: 1, scapegoat: 1 } };
  assert.equal((await gm("updateDeck", { deckRevision: 0, config: { ...config, composition: { ...config.composition, wolf: 1 } } })).status, 400);
  const setup = (await gm("updateDeck", { deckRevision: 0, config })).data.deck;
  const revision = { deckRevision: setup.deckRevision, rosterRevision: setup.rosterRevision };
  assert.equal((await doubleRoom.read(tokens[0])).data.lobbySettings.config.ruleset, ruleset);
  const check = (await gm("reviewDeck", { ...revision, acknowledgeWarnings: true })).data.review;
  assert.equal((await gm("deal", { ...revision, opId: check.reference })).status, 200);
  const host = (await doubleRoom.read(doubleRoom.hostToken)).data;
  const hands = host.game.doubleFace.hands;
  assert.equal(Object.values(hands).flat().filter((role) => role === "wolf").length, 2);
  for (const [i, token] of tokens.entries()) {
    const player = (await doubleRoom.read(token)).data;
    assert.deepEqual(player.myHand, hands[i + 1]);
    assert.equal(player.myRole, null);
    assert.equal(player.game, undefined);
    assert.equal(player.roles, undefined);
    assert.equal(player.finished, undefined);
    assert.deepEqual(player.publicRoles, ruleset === "double-public-role"
      ? Object.fromEntries(Object.entries(hands).map(([seat, hand]) => [seat, hand[0]])) : undefined);
  }
  const spectator = (await doubleRoom.read(randomUUID())).data;
  assert.equal(spectator.myHand, undefined);
  assert.equal(spectator.publicRoles, undefined);
  assert.equal((await gm("manualOverride", {
    gameNo: 1, gameRevision: host.gameRevision,
    override: { kind: "setLovers", lovers: [1, 2], reason: "Record the table's Cupid selection" },
  })).status, 200);
  const lovers = await Promise.all(tokens.slice(0, 2).map((token) => doubleRoom.read(token)));
  for (const [i, { data }] of lovers.entries()) {
    const partner = 2 - i;
    assert.equal(data.myFaction, "cupid");
    assert.equal(data.partner, undefined);
    assert.deepEqual(data.partnerAbilities, { seat: partner, roles: hands[partner].filter((role) => role !== "villager" && role !== "wolf") });
  }
  assert.equal((await doubleRoom.read(tokens[2])).data.partnerAbilities, undefined);
}

console.log("PASS: atomic deck review and deal, public lobby privacy, both Double Face deals, Hunter precedence, frozen recap and rematch");
