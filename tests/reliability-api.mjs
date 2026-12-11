// SPEC-11 C2: receipts and revisions under replay, eviction, races and lost device tokens.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { base, prepareDeck } from "./helpers.mjs";

async function call(token, body, code) {
  const res = await fetch(`${base}/api/room${body ? "" : `?code=${code}&game=1`}`, {
    method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-token": token }, body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}
async function fixture(size, composition) {
  const { data: { code, hostToken } } = await call("", { action: "create", seatCount: size });
  const send = async (action, fields, token = hostToken) => call(token, { action, code, ...fields });
  const ok = async (action, fields, token = hostToken) => {
    const res = await send(action, fields, token);
    assert.equal(res.status, 200, `${action}: ${JSON.stringify(res.data)}`);
    return res.data;
  };
  const read = (token = hostToken) => call(token, undefined, code).then((res) => res.data);
  const players = Array.from({ length: size }, () => randomUUID());
  for (const [i, token] of players.entries()) await ok("seat", { seat: i + 1, name: `P${i + 1}` }, token);
  const prepared = await prepareDeck(ok, (await read()).room, composition);
  return { code, hostToken, send, ok, read, players, prepared };
}

const composition = { wolf: 2, seer: 1, guard: 1, witch: 1, villager: 3 };
const g = await fixture(8, composition);

// deal: the same opId with different deck/roster revisions is not the same request.
const dealBody = { ...g.prepared };
const dealt = await g.ok("deal", dealBody);
assert.notEqual(dealt.idempotent, true);
assert.equal((await g.ok("deal", dealBody)).idempotent, true);
const changedDeal = await g.send("deal", { ...dealBody, deckRevision: dealBody.deckRevision + 1 });
assert.equal(changedDeal.status, 409, "Same opId, different deal payload: 409");
assert.equal((await g.read()).room.gameNo, 1);

// Player refresh keeps seat and role; a different device cannot take the seat or see the role.
const first = await g.read(g.players[2]);
assert.equal(first.mySeat, 3);
assert.ok(first.myRole);
assert.deepEqual((({ realtime, ...rest }) => rest)(await g.read(g.players[2])), (({ realtime, ...rest }) => rest)(first));
const stranger = randomUUID();
assert.equal((await g.send("seat", { seat: 3, name: "Thief", gameNo: 1 }, stranger)).status, 409);
const lost = await g.read(stranger);
assert.equal(lost.mySeat, null);
assert.equal(lost.myRole, null);
assert.equal((await g.read(g.players[2])).mySeat, 3);


// Night publish: same opId + same payload does not run twice; a different payload under that opId is a 409.
const host = await g.read();
const night = { gameNo: 1, gameRevision: 0, draftRevision: host.manualDraft.revision };
await g.ok("manualPreviewNight", night);
const publishId = randomUUID();
const publish = { ...night, opId: publishId };
assert.equal((await g.send("manualPublishNight", { ...publish, draftRevision: 999 })).status, 409);
const published = await g.ok("manualPublishNight", publish);
assert.equal(published.gameRevision, 1);
const again = await g.ok("manualPublishNight", publish);
assert.equal(again.idempotent, true);
assert.equal(again.gameRevision, 1);
assert.equal((await g.send("manualPublishNight", { ...publish, draftRevision: publish.draftRevision + 1 })).status, 409, "Same opId, different payload: 409");
const afterOnce = await g.read();
assert.equal(afterOnce.gameRevision, 1);
const nightEvents = afterOnce.game.log.length;

// Receipt eviction: the receipt store holds 96. Push the publish receipt out with real committed operations, then replay it.
let revision = 1;
for (let i = 0; i < 100; i++) {
  const note = await g.ok("manualOverride", { gameNo: 1, gameRevision: revision, opId: randomUUID(), override: { kind: "note", reason: `note ${i}` } });
  revision = note.gameRevision;
}
assert.equal(revision, 101);
const replay = await g.send("manualPublishNight", publish);
assert.equal(replay.status, 409, "An evicted receipt cannot replay a publication: revisions stop it");
const afterEvict = await g.read();
assert.equal(afterEvict.gameRevision, 101);
assert.equal(afterEvict.game.log.filter((e) => e.kind !== "note").length, nightEvents - afterOnce.game.log.filter((e) => e.kind === "note").length);
assert.equal(afterEvict.publicState.publicRevision, afterOnce.publicState.publicRevision);

// Receipts hold digests only.
const roomText = JSON.stringify(afterEvict);
assert.doesNotMatch(roomText, /manualReceipts|dayReceipts|roomInstanceId|hostToken/);

// Rematch: finish a small game, then the same opId with a different revision is a 409 and never a second lobby reset.
const h = await fixture(3, { wolf: 1, villager: 2 });
await h.ok("deal", h.prepared);
const hostH = await h.read();
const wolfSeat = Number(Object.keys(hostH.room.roles).find((seat) => hostH.room.roles[seat] === "wolf"));
const draft = hostH.manualDraft.revision;
await h.ok("manualPreviewNight", { gameNo: 1, gameRevision: 0, draftRevision: draft });
await h.ok("manualPublishNight", { gameNo: 1, gameRevision: 0, draftRevision: draft, opId: randomUUID() });
let dayRev = 1;
const villagers = Object.keys(hostH.room.roles).map(Number).filter((seat) => seat !== wolfSeat);
// Hang the wolf so the village wins, then publish the finish.
const saveDay = await h.send("manualSaveDay", { gameNo: 1, gameRevision: dayRev, draftRevision: 0, decision: { kind: "direct", seat: wolfSeat } });
assert.equal(saveDay.status, 200, JSON.stringify(saveDay.data));
{
  const review = (await h.ok("manualPreviewDay", { gameNo: 1, gameRevision: dayRev, draftRevision: 1 })).review;
  const pub = await h.ok("manualPublishDay", { gameNo: 1, gameRevision: dayRev, draftRevision: 1, reference: review.reference, opId: review.reference });
  dayRev = pub.gameRevision;
  const finish = await h.send("manualPublishFinish", { gameNo: 1, gameRevision: dayRev, opId: "finish-x" });
  assert.equal(finish.status, 200, JSON.stringify(finish.data));
  {
    const rematch = { gameNo: 1, gameRevision: finish.data.gameRevision, opId: "rematch-a" };
    await h.ok("rematch", rematch);
    assert.equal((await h.ok("rematch", rematch)).idempotent, true);
    assert.equal((await h.send("rematch", { ...rematch, gameRevision: rematch.gameRevision + 1 })).status, 409, "Same rematch opId, different revision: 409");
    assert.equal((await h.read()).room.status, "lobby");
    assert.equal(villagers.length, 2);
  }
}
console.log("PASS: replay, eviction, payload mismatch, token loss and refresh");
