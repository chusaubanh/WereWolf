import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { api, base, prepareDeck } from "./helpers.mjs";
import { isPublishedChronicle } from "../lib/chronicle.ts";

assert.equal(new URL(base).hostname, "127.0.0.1");

export async function setup(composition, prefix) {
  const seatCount = Object.values(composition).reduce((sum, count) => sum + count, 0);
  const { code, hostToken } = await api("", { action: "create", seatCount });
  const players = Array.from({ length: seatCount }, () => randomUUID());
  for (const [i, token] of players.entries()) {
    await api(token, { action: "seat", code, seat: i + 1, name: `${prefix} ${i + 1}` });
  }
  const read = (token = hostToken) => api(token, undefined, code);
  const send = (action, fields) => api(hostToken, { action, code, gameNo: 1, ...fields });
  const dealt = await send("deal", await prepareDeck(send, (await read()).room, composition));
  const roles = (await read()).room.roles;
  const seat = (role) => Number(Object.keys(roles).find((seat) => roles[seat] === role));
  async function command(id, kind, targets = [], reason) {
    const { nightConsole, gameRevision, manualDraft } = await read();
    const { instance } = nightConsole.steps.find((step) => step.id === id);
    return send("manualConsole", { gameRevision, draftRevision: manualDraft.revision, opId: randomUUID(), command: { instance, kind, targets, reason } });
  }
  async function record(id, targets, reason) {
    await command(id, "record", targets, reason);
    await command(id, "acknowledge");
  }
  async function dawn() {
    const { gameRevision, manualDraft } = await read();
    const fields = { gameRevision, draftRevision: manualDraft.revision };
    await send("manualPreviewNight", { ...fields, allowIncomplete: true });
    return send("manualPublishNight", { ...fields, opId: randomUUID() });
  }
  async function vote(seat, sacrifice) {
    const { gameRevision, dayDraft } = await read();
    const { draft } = await send("manualSaveDay", {
      gameRevision, draftRevision: dayDraft?.revision ?? 0, decision: { kind: "direct", seat, ...(sacrifice && { sacrifice: true }) },
    });
    const fields = { gameRevision, draftRevision: draft.revision };
    const { review: { reference } } = await send("manualPreviewDay", fields);
    assert.equal((await read(players[0])).finished, undefined);
    return send("manualPublishDay", { ...fields, reference, opId: reference });
  }
  async function nextNight() {
    return send("manualStartNight", { gameRevision: (await read()).gameRevision, opId: randomUUID() });
  }
  async function finish() {
    const { gameRevision, finishReview } = await read();
    assert.equal(finishReview.publication, "preview");
    assert.equal((await read(players[0])).finished, undefined);
    const fields = { gameRevision, opId: randomUUID() };
    const { finished } = await send("manualPublishFinish", fields);
    assert.ok(isPublishedChronicle(finished));
    assert.equal(finished.gameId, dealt.gameId);
    assert.deepEqual((await send("manualPublishFinish", fields)).finished, finished);
    assert.deepEqual((await read(players[0])).finished, finished);
    return finished;
  }
  return { code, hostToken, players, dealt, read, send, seat, record, command, dawn, vote, nextNight, finish };
}

if (import.meta.main) {
  const room = await setup({ wolf: 1, vampire: 1, martyr: 1, troublemaker: 1, villager: 3 }, "Dusk");
  const wolf = room.seat("wolf");
  const victim = room.seat("villager");
  const martyr = room.seat("martyr");
  await room.record("vampire", [victim]);
  await room.record("troublemaker");
  await room.dawn();
  await room.vote(wolf, true);
  await room.vote(null);
  await room.nextNight();
  await room.dawn();
  await room.vote(wolf);
  await room.nextNight();
  await room.dawn();
  await room.vote(room.seat("vampire"));
  const dusk = await room.finish();
  assert.deepEqual(dusk.events.filter(({ fact }) => ["vampireScheduled", "martyrSubstitution", "vampireResolved"].includes(fact.kind))
    .map(({ phase, fact }) => [phase.kind, phase.n, fact]), [
    ["night", 1, { kind: "vampireScheduled", seat: victim }],
    ["day", 1, { kind: "martyrSubstitution", condemnedSeat: wolf, martyrSeat: martyr }],
    ["day", 1, { kind: "vampireResolved", seat: victim, outcome: "died" }],
  ]);

  const info = await setup({ wolf: 1, seer: 1, auraseer: 1, mysticseer: 1, beholder: 1, pi: 1, insomniac: 1, villager: 1 }, "Knowledge");
  const wolfSeat = info.seat("wolf");
  const seer = info.seat("seer");
  for (const [id, targets] of [["auraseer", [seer]], ["mysticseer", [seer]], ["beholder", []], ["pi", [wolfSeat]]]) {
    await info.record(id, targets);
  }
  await info.record("mysticseer", [wolfSeat], "Synthetic correction");
  for (const step of (await info.read()).nightConsole.steps) {
    if (step.called || step.id === "insomniac") continue;
    if (step.decision === "pending") await info.command(step.id, "decline");
    await info.command(step.id, "acknowledge");
  }
  await info.record("insomniac");
  const before = await info.read(info.players[0]);
  assert.ok(!JSON.stringify(before).includes("knowledgeVerdict"));
  await info.dawn();
  await info.vote(wolfSeat);
  const verified = await info.finish();
  const facts = verified.events.flatMap(({ fact }) => fact.kind === "knowledgeVerdict" ? [fact] : []);
  assert.equal(facts.length, 5);
  for (const fact of facts) assert.deepEqual(fact.holder, { role: fact.check, seat: info.seat(fact.check) });
  assert.equal(facts.find(({ check }) => check === "mysticseer").observedRole, "wolf");
  assert.equal(facts.find(({ check }) => check === "auraseer").special, true);
  assert.equal(facts.find(({ check }) => check === "beholder").seerSeat, seer);
  assert.equal(facts.find(({ check }) => check === "pi").hasWolf, true);
  assert.equal(typeof facts.find(({ check }) => check === "insomniac").neighborAwake, "boolean");
  const history = await setup({ wolf: 1, seer: 1, doppelganger: 1, drunk: 1, cursed: 1, villager: 4 }, "History");
  const deadSeer = history.seat("seer");
  const cursed = history.seat("cursed");
  const drunk = history.seat("drunk");
  const copy = history.seat("doppelganger");
  const reserve = (await history.read()).game.ultimate.reserve;
  await history.record("doppelganger", [deadSeer]);
  await history.record("wolf", [deadSeer]);
  await history.dawn();
  await history.vote(null);
  await history.nextNight();
  await history.record("wolf", [cursed]);
  await history.dawn();
  await history.vote(history.seat("wolf"));
  await history.nextNight();
  await history.dawn();
  await history.vote(cursed);
  if (reserve === "wolf") {
    await history.nextNight();
    await history.dawn();
    await history.vote(drunk);
  }
  const changes = (await history.finish()).events.filter(({ fact }) => fact.kind === "identityChange");
  assert.ok(changes.some(({ phase, fact }) => phase.n === 1 && fact.seat === copy && fact.roleAfter === "seer"));
  assert.ok(changes.some(({ phase, fact }) => phase.n === 2 && fact.seat === cursed && fact.factionAfter === "wolf"));
  const drink = changes.filter(({ fact }) => fact.seat === drunk);
  if (reserve === "villager") assert.deepEqual(drink, []);
  else {
    assert.equal(drink.length, 1);
    assert.deepEqual(drink[0].phase, { kind: "night", n: 3 });
    assert.equal(drink[0].fact.source, "nightStart");
    assert.equal(drink[0].fact.roleAfter, reserve);
  }
  console.log(`PASS: acknowledged verdicts, correction, private preview, Martyr, Vampire dusk, Doppelgänger, cursed conversion and Drunk (${reserve})`);
}
