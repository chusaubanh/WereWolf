// SPEC-11 Phase B API tests (REC-01..REC-05). Needs the default dev server: it uses the fixed development recovery key.
// REC-02 expiry only runs when the server was started with WEREWOLF_TRANSFER_TTL_MS=1500 (see the end of the file).
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { base, prepareDeck } from "./helpers.mjs";
import { formatCode, generateCode, generateToken } from "../lib/recovery-code.ts";

const plaintext = new Set(); // every code ever issued: none may appear in a response unless it is a one-time response
async function call(method, token, body, query = "", oneTime = false) {
  const response = await fetch(`${base}/api/room${query}`, {
    method, headers: { "content-type": "application/json", "x-token": token }, body: body && JSON.stringify(body),
  });
  const text = await response.text();
  assert.ok(!/verifier/i.test(text), `verifier leaked: ${text.slice(0, 120)}`);
  if (!oneTime) for (const secret of plaintext) assert.ok(!text.includes(secret), "a plaintext credential came back in a response");
  return { status: response.status, text, data: JSON.parse(text) };
}
const ok = (result) => (assert.equal(result.status, 200, result.text), result.data);
const DENIED = "Mã không đúng hoặc đã hết hạn.";

async function fixture(size, seated = size) {
  const created = ok(await call("POST", "", { action: "create", seatCount: size }, "", true));
  assert.equal(created.recoveryConfigured, true);
  assert.match(created.recoveryCode, /^[A-Z2-9]{12}$/);
  plaintext.add(created.recoveryCode);
  const room = { code: created.code, hostToken: created.hostToken, recoveryCode: created.recoveryCode, players: [] };
  room.send = (action, fields = {}, token = room.hostToken, oneTime = false) => call("POST", token, { action, code: room.code, ...fields }, "", oneTime);
  room.read = (token = room.hostToken) => call("GET", token, undefined, `?code=${room.code}&game=1`);
  room.host = async () => ok(await room.read());
  for (let seat = 1; seat <= seated; seat++) {
    const token = generateToken(); // 43 characters: the shape a seat token must be to collide with a host token
    room.players.push({ token, seat });
    ok(await room.send("seat", { seat, name: `Ghế ${seat}` }, token));
  }
  room.prepare = async (composition) => prepareDeck(async (action, fields) => ok(await room.send(action, fields)), (await room.host()).room, composition);
  return room;
}

// What a recovery must never change: everything the host sees except auth metadata and per-read values.
const gameplay = ({ recovery, hostEpoch, transfer, realtime, serverNow, ...rest }) => rest;
const playerView = async (room) => Object.fromEntries(await Promise.all(room.players.map(async ({ token, seat }) => {
  const { realtime, ...view } = ok(await room.read(token));
  assert.ok(!/recovery|transfer|hostEpoch|nextHostToken/i.test(JSON.stringify(view)), "no host credential data in a player view");
  return [seat, view];
})));

function claimBody(room, kind, code, next = {}) {
  const fresh = { nextHostToken: generateToken(), nextRecoveryCode: generateCode(), opId: randomUUID(), ...next };
  return { fresh, body: { action: kind === "transfer" ? "claimHostTransfer" : "recoverHost", code: room.code,
    [kind === "transfer" ? "transferCode" : "recoveryCode"]: code, ...fresh } };
}
const sendClaim = (body, device = randomUUID()) => call("POST", device, body, "", false);

// Hands the room to a "fresh browser" (no stored host token) and proves gameplay is untouched and the old token is dead.
async function takeOver(room, kind) {
  const beforeHost = gameplay(await room.host());
  const beforePlayers = await playerView(room);
  const oldToken = room.hostToken;
  let code = room.recoveryCode;
  const epoch = (await room.host()).hostEpoch;
  if (kind === "transfer") {
    const issued = ok(await room.send("createHostTransfer", { opId: randomUUID() }, oldToken, true));
    assert.match(issued.transferCode, /^[A-Z2-9]{12}$/);
    assert.ok(issued.expiresAt > Date.now());
    plaintext.add(issued.transferCode);
    code = issued.transferCode;
  }
  const { fresh, body } = claimBody(room, kind, code);
  const result = await sendClaim(body);
  assert.equal(result.status, 200, result.text);
  assert.deepEqual(Object.keys(result.data).sort(), ["hostEpoch", "ok"]);
  plaintext.add(fresh.nextRecoveryCode);
  assert.equal(result.data.hostEpoch, epoch + 1);
  assert.equal((await room.send("config", { seatCount: 5 }, oldToken)).status, 403, "old token rejected on POST");
  assert.equal((await room.send("config", { seatCount: 5 }, oldToken)).data.error, "Chỉ quản trò mới làm được việc này.");
  assert.equal(ok(await room.read(oldToken)).as, "player", "old token is no host on GET");
  assert.equal((await room.read(oldToken)).text.includes("roles"), false, "old token sees no host data");
  room.hostToken = fresh.nextHostToken;
  room.recoveryCode = fresh.nextRecoveryCode;
  const after = await room.host();
  assert.deepEqual(gameplay(after), beforeHost, `${kind}: host view unchanged`);
  assert.equal(after.hostEpoch, epoch + 1);
  assert.deepEqual(after.recovery, { configured: true });
  assert.equal(after.transfer, null, "claim consumes any transfer");
  assert.deepEqual(await playerView(room), beforePlayers, `${kind}: player views unchanged`);
  // the consumed / replaced credentials are dead
  assert.equal((await sendClaim({ ...body, opId: randomUUID(), nextHostToken: generateToken(), nextRecoveryCode: generateCode() })).status, 403, "replay of a used code");
  return { ...fresh, body };
}

// ---------- REC-01 / REC-05: every phase, with both kinds of credential --------------------------------------------
const lobby = await fixture(5);
const listed = ok(await lobby.send("updateDeck", { gameNo: 0, deckRevision: 0, config: { composition: { wolf: 1, hunter: 1, villager: 1, tanner: 1, cupid: 1 }, mode: "manual", discussionMinutes: 3 } }));
await takeOver(lobby, "recovery");
await takeOver(lobby, "transfer");
assert.equal((await lobby.host()).room.lobbyDeck.deckRevision, listed.deck.deckRevision, "lobby deck draft survives");
assert.equal((await lobby.host()).hostEpoch, 2);

const room = await fixture(5);
const composition = { wolf: 1, hunter: 1, villager: 1, tanner: 1, cupid: 1 };
const chronicleDeal = ok(await room.send("deal", await room.prepare(composition)));
const dealt = await room.host();
const find = (id) => Number(Object.keys(dealt.room.roles).find((seat) => dealt.room.roles[seat] === id));
const gm = (action, fields) => room.send(action, { gameNo: 1, ...fields });
const roomToken = (id) => room.players[find(id) - 1].token;

await takeOver(room, "recovery"); // night 1, nothing recorded yet
const pair = ok(await gm("manualRecordAction", { gameRevision: 0, draftRevision: (await room.host()).manualDraft.revision,
  input: { stepId: "cupid", mode: "record", target: find("tanner"), target2: find("hunter") } }));
await takeOver(room, "transfer"); // night draft with a recorded step
assert.deepEqual((await room.host()).manualDraft, pair.draft);
const night = { gameRevision: 0, draftRevision: pair.draft.revision };
ok(await gm("manualPreviewNight", night));
await takeOver(room, "recovery"); // previewed night
ok(await gm("manualPublishNight", night));
ok(await gm("manualSaveDay", { gameRevision: 1, draftRevision: 0, decision: { kind: "direct", seat: find("tanner") } }));
const savedDay = (await room.host()).dayDraft;
assert.ok(savedDay);
await takeOver(room, "recovery"); // day review: saved day draft
assert.deepEqual((await room.host()).dayDraft, savedDay);
const { review } = ok(await gm("manualPreviewDay", { gameRevision: 1, draftRevision: 1 }));
await takeOver(room, "transfer");
ok(await gm("manualPublishDay", { gameRevision: 1, draftRevision: 1, opId: review.reference, reference: review.reference }));
assert.equal((await room.host()).game.pendingHunter !== undefined, true);
const pendingBefore = await room.host();
await takeOver(room, "recovery"); // hunter pending
await takeOver(room, "transfer");
assert.deepEqual((await room.host()).game.pendingHunter, pendingBefore.game.pendingHunter);
const shot = { gameRevision: 2, seat: find("wolf") };
const { review: hunter } = ok(await gm("manualPreviewHunter", shot));
ok(await gm("manualResolveHunter", { ...shot, opId: hunter.reference, reference: hunter.reference }));
const reviewBefore = (await room.host()).finishReview;
assert.ok(reviewBefore, "finish review is waiting for publication");
await takeOver(room, "recovery"); // finish review, winner confirmed, nothing published
await takeOver(room, "transfer");
assert.deepEqual((await room.host()).finishReview, reviewBefore);
assert.equal((await room.read(room.players[0].token)).data.finished, undefined, "players still see no recap");
ok(await gm("manualPublishFinish", { gameRevision: 3, opId: "finish" }));
const recap = (await room.host()).finished;
assert.ok(recap);
assert.equal(recap.publication, "published");
assert.equal(recap.gameId, chronicleDeal.gameId);
assert.equal(recap.startedAt, chronicleDeal.startedAt);
await takeOver(room, "transfer"); // published recap
assert.deepEqual((await room.host()).finished, recap);
assert.deepEqual(ok(await room.read(room.players[0].token)).finished, recap);
ok(await gm("rematch", { gameRevision: 4, opId: "rematch" }));
const rematchLobby = await room.host();
await takeOver(room, "transfer"); // rematch lobby
assert.equal((await room.host()).room.gameNo, rematchLobby.room.gameNo);
await takeOver(room, "recovery");
assert.deepEqual((await room.host()).seats, rematchLobby.seats);

// Night draft that already holds console calls
const consoleRoom = await fixture(5);
ok(await consoleRoom.send("deal", await consoleRoom.prepare({ wolf: 1, seer: 1, guard: 1, villager: 2 })));
const consoleHost = await consoleRoom.host();
const wolfStep = consoleHost.nightConsole.steps.find((step) => step.id === "wolf");
const target = Number(Object.keys(consoleHost.room.roles).find((seat) => consoleHost.room.roles[seat] === "villager"));
const called = ok(await consoleRoom.send("manualConsole", { gameNo: 1, gameRevision: 0, draftRevision: consoleHost.manualDraft.revision, opId: randomUUID(),
  command: { instance: wolfStep.instance, kind: "record", ability: "action", targets: [target] } }));
assert.ok(called.draft.console, "console calls recorded");
await takeOver(consoleRoom, "recovery");
assert.deepEqual((await consoleRoom.host()).manualDraft, called.draft);

// Double Face: both rulesets keep every hand
for (const ruleset of ["double-public-role", "double-secret-roles"]) {
  const doubleRoom = await fixture(7);
  const config = { schemaVersion: 2, deckId: "double-face", rulesVersion: 1, ruleset, mode: "manual", discussionMinutes: 3,
    composition: { seer: 1, hunter: 1, witch: 1, cupid: 1, guard: 1, elder: 1, scapegoat: 1 } };
  const setup = ok(await doubleRoom.send("updateDeck", { gameNo: 0, deckRevision: 0, config })).deck;
  const checked = ok(await doubleRoom.send("reviewDeck", { gameNo: 0, deckRevision: setup.deckRevision, rosterRevision: setup.rosterRevision, acknowledgeWarnings: true })).review;
  ok(await doubleRoom.send("deal", { gameNo: 0, deckRevision: setup.deckRevision, rosterRevision: setup.rosterRevision, opId: checked.reference }));
  const hands = (await doubleRoom.host()).game.doubleFace.hands;
  await takeOver(doubleRoom, "recovery");
  await takeOver(doubleRoom, "transfer");
  assert.deepEqual((await doubleRoom.host()).game.doubleFace.hands, hands);
  assert.deepEqual(ok(await doubleRoom.read(doubleRoom.players[0].token)).myHand, hands[1]);
}

// ---------- REC-02: nothing grants authority by mistake -------------------------------------------------------------
const a = await fixture(5, 3);
const b = await fixture(5, 0);
const base2 = (kind, code) => claimBody(a, kind, code).body;
const denied = async (body, label) => {
  const result = await sendClaim(body);
  assert.equal(result.status, 403, `${label}: ${result.text}`);
  assert.equal(result.data.error, DENIED, label);
  assert.equal((await a.read(a.hostToken)).data.as, "host", `${label}: authority unchanged`);
};
await denied(base2("recovery", generateCode()), "wrong recovery code");
await denied(base2("transfer", generateCode()), "transfer code that was never issued");
await denied(base2("recovery", b.recoveryCode), "recovery code of another room");
await denied({ ...base2("recovery", b.recoveryCode), code: "ZZZZ" }, "missing room looks the same as a wrong code");
await denied(base2("recovery", a.recoveryCode.replace(/^./, (c) => (c === "A" ? "B" : "A"))), "one character off");
const issued = ok(await a.send("createHostTransfer", { opId: randomUUID() }, a.hostToken, true));
plaintext.add(issued.transferCode);
assert.deepEqual((await a.host()).transfer, { expiresAt: issued.expiresAt }, "the host sees only the expiry");
await denied(base2("recovery", issued.transferCode), "transfer code used as a recovery code");
await denied(base2("transfer", a.recoveryCode), "recovery code used as a transfer code");
await denied({ ...base2("recovery", a.recoveryCode), code: b.code }, "right code, wrong room");
await denied({ ...base2("recovery", a.recoveryCode), nextRecoveryCode: a.recoveryCode }, "recovery code reused as the next recovery code");
await denied({ ...base2("recovery", a.recoveryCode), nextHostToken: a.hostToken }, "next host token equal to the current one");
await denied({ ...base2("recovery", a.recoveryCode), nextHostToken: a.players[0].token }, "next host token taken from a seat");
for (const [label, patch] of Object.entries({
  "short recovery code": { recoveryCode: "ABC" }, "confusable characters": { recoveryCode: "OOOO-1111-IIII" }, "number": { recoveryCode: 123456789012 },
  "missing next token": { nextHostToken: undefined }, "short next token": { nextHostToken: generateToken().slice(1) },
  "padded next token": { nextHostToken: generateToken() + "=" }, "bad next recovery": { nextRecoveryCode: "nope" }, "missing opId": { opId: undefined },
  "array body field": { nextHostToken: [generateToken()] },
})) {
  const result = await sendClaim({ ...base2("recovery", a.recoveryCode), ...patch });
  assert.equal(result.status, 400, `${label}: ${result.text}`);
}
assert.equal((await sendClaim({ ...base2("recovery", a.recoveryCode), action: "claimHostTransfer", transferCode: undefined })).status, 400);
// a rejected claim must not cost the real host anything, and must not consume the transfer
assert.equal(ok(await a.read(a.hostToken)).as, "host");
assert.ok((await a.host()).transfer);
assert.equal((await sendClaim({ ...base2("recovery", a.recoveryCode), nextHostToken: undefined })).status, 400);
// explicit cancel: the code stops working and cancelling twice is fine
ok(await a.send("cancelHostTransfer", { opId: randomUUID() }));
assert.equal((await a.send("cancelHostTransfer", { opId: randomUUID() })).data.idempotent, true);
assert.equal((await a.host()).transfer, null);
await denied(base2("transfer", issued.transferCode), "cancelled transfer");
// a newer transfer replaces the older one
const first = ok(await a.send("createHostTransfer", { opId: randomUUID() }, a.hostToken, true));
const second = ok(await a.send("createHostTransfer", { opId: randomUUID() }, a.hostToken, true));
plaintext.add(first.transferCode).add(second.transferCode);
await denied(base2("transfer", first.transferCode), "replaced transfer");
// only the host manages credentials
for (const action of ["rotateRecovery", "createHostTransfer", "cancelHostTransfer"]) {
  assert.equal((await a.send(action, { opId: randomUUID(), nextRecoveryCode: generateCode() }, a.players[0].token)).status, 403, action);
  assert.equal((await a.send(action, { opId: randomUUID(), nextRecoveryCode: generateCode() }, randomUUID())).status, 403, action);
}
assert.equal((await a.send("rotateRecovery", { opId: randomUUID(), nextRecoveryCode: "bad" })).status, 400);
assert.equal((await a.send("rotateRecovery", { nextRecoveryCode: generateCode() })).status, 400);
// guardrail: a device holding a seat in a dealt game cannot take over (a lobby is fine)
const g = await fixture(5);
ok(await g.send("deal", await g.prepare({ wolf: 1, villager: 4 })));
const gate = ok(await g.send("createHostTransfer", { opId: randomUUID() }, g.hostToken, true));
plaintext.add(gate.transferCode);
const seated = claimBody(g, "transfer", gate.transferCode).body;
const refused = await sendClaim(seated, g.players[2].token);
assert.equal(refused.status, 409, refused.text);
assert.equal(refused.data.error, "Thiết bị này đang giữ một ghế trong ván. Hãy nhận quyền trên thiết bị khác.");
assert.equal(ok(await g.read(g.hostToken)).as, "host");
assert.equal((await sendClaim(claimBody(g, "transfer", generateCode()).body, g.players[2].token)).status, 403, "a wrong code still says nothing about seats");
assert.equal((await sendClaim(seated, randomUUID())).status, 200, "the same code works on a device without a seat");
// ...but recovery with a recovery code is allowed from any device, and an unseated host device has no guardrail in a lobby
const seatedRecovery = claimBody(a, "recovery", a.recoveryCode);
assert.equal((await sendClaim(seatedRecovery.body, a.players[0].token)).status, 200);
a.hostToken = seatedRecovery.fresh.nextHostToken;

// ---------- rotateRecovery -------------------------------------------------------------------------------------------
const r = await fixture(5, 0);
const oldCode = r.recoveryCode;
const next = generateCode();
plaintext.add(next);
assert.deepEqual(Object.keys(ok(await r.send("rotateRecovery", { opId: randomUUID(), nextRecoveryCode: formatCode(next) }))).sort(), ["ok"]);
assert.equal(ok(await r.send("rotateRecovery", { opId: randomUUID(), nextRecoveryCode: next })).idempotent, true, "retrying the same rotation");
assert.equal((await r.host()).hostEpoch, 0, "rotating the recovery code is not a host change");
await (async () => { r.recoveryCode = oldCode; await assert.rejects(takeOver(r, "recovery")); })();
r.recoveryCode = next;
await takeOver(r, "recovery");

// ---------- REC-03: races -------------------------------------------------------------------------------------------
for (let round = 0; round < 3; round++) {
  const c = await fixture(5, 0);
  const one = claimBody(c, "recovery", c.recoveryCode).body;
  const two = claimBody(c, "recovery", c.recoveryCode).body;
  const results = await Promise.all([sendClaim(one), sendClaim(two)]);
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 403], `round ${round}: exactly one winner`);
  const winner = results[0].status === 200 ? one : two;
  assert.equal(ok(await c.read(winner.nextHostToken)).as, "host");
  assert.equal(ok(await c.read((winner === one ? two : one).nextHostToken)).as, "player");
  assert.equal(ok(await c.read(winner.nextHostToken)).hostEpoch, 1);
}
{ // a recovery code and a transfer code racing: still one winner
  const c = await fixture(5, 0);
  const t = ok(await c.send("createHostTransfer", { opId: randomUUID() }, c.hostToken, true));
  const viaRecovery = claimBody(c, "recovery", c.recoveryCode).body;
  const viaTransfer = claimBody(c, "transfer", t.transferCode).body;
  const results = await Promise.all([sendClaim(viaRecovery), sendClaim(viaTransfer)]);
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 403]);
}
for (let round = 0; round < 3; round++) { // cancel versus claim
  const c = await fixture(5, 0);
  const t = ok(await c.send("createHostTransfer", { opId: randomUUID() }, c.hostToken, true));
  const claim = claimBody(c, "transfer", t.transferCode).body;
  const [cancel, claimed] = await Promise.all([c.send("cancelHostTransfer", { opId: randomUUID() }), sendClaim(claim)]);
  assert.equal([cancel, claimed].filter(({ status }) => status === 200).length, 1, `round ${round}: ${cancel.status}/${claimed.status}`);
  assert.equal((await c.read(claim.nextHostToken)).data.as === "host", claimed.status === 200);
}
{ // an old-host mutation that is already in flight is re-checked after the claim commits
  const c = await fixture(6, 0);
  const claim = claimBody(c, "recovery", c.recoveryCode);
  const burst = Array.from({ length: 24 }, (_, i) => c.send("config", { gameNo: 0, seatCount: 6 + (i % 2) }));
  const [claimed, ...results] = await Promise.all([sendClaim(claim.body), ...burst]);
  assert.equal(claimed.status, 200);
  assert.ok(results.every(({ status }) => [200, 403].includes(status)), results.map(({ status }) => status).join());
  assert.equal((await c.send("config", { gameNo: 0, seatCount: 8 })).status, 403, "after the claim the old token is dead");
  const view = ok(await c.read(claim.fresh.nextHostToken));
  assert.equal(view.as, "host");
  assert.equal(view.hostEpoch, 1);
  assert.ok([6, 7].includes(view.room.seatCount), "a committed old-host change was kept, none was lost to the claim");
}

// ---------- REC-04: lost responses ----------------------------------------------------------------------------------
{
  const c = await fixture(5, 2);
  const { fresh, body } = claimBody(c, "recovery", c.recoveryCode);
  await fetch(`${base}/api/room`, { method: "POST", headers: { "content-type": "application/json", "x-token": "device" }, body: JSON.stringify(body) }).then((res) => res.body?.cancel());
  assert.equal(ok(await c.read(fresh.nextHostToken)).as, "host", "probing with nextHostToken shows the claim committed");
  const again = await sendClaim(body);
  assert.equal(again.status, 200, again.text);
  assert.equal(again.data.idempotent, true);
  assert.equal(ok(await c.read(fresh.nextHostToken)).hostEpoch, 1, "a retry rotates nothing");
  assert.equal((await sendClaim({ ...body, nextRecoveryCode: generateCode() })).status, 403, "same token, different recovery code is not a retry");
  assert.equal((await sendClaim({ ...body, nextHostToken: generateToken() })).status, 403, "a retry with other credentials is a new claim and the code is spent");
  // a later rotation closes the retry window
  ok(await c.send("rotateRecovery", { opId: randomUUID(), nextRecoveryCode: generateCode() }, fresh.nextHostToken));
  assert.equal((await sendClaim(body)).status, 403, "replay after a later rotation");
  assert.equal(ok(await c.read(fresh.nextHostToken)).as, "host");
  // a transfer retry behaves the same way
  const t = ok(await c.send("createHostTransfer", { opId: randomUUID() }, fresh.nextHostToken, true));
  const transfer = claimBody(c, "transfer", t.transferCode);
  assert.equal((await sendClaim(transfer.body)).status, 200);
  assert.equal((await sendClaim(transfer.body)).data.idempotent, true);
  assert.equal(ok(await c.read(transfer.fresh.nextHostToken)).hostEpoch, 2);
  // response lost on rotateRecovery: the retry is idempotent
  const code = generateCode();
  ok(await c.send("rotateRecovery", { opId: "same", nextRecoveryCode: code }, transfer.fresh.nextHostToken));
  assert.equal(ok(await c.send("rotateRecovery", { opId: "same", nextRecoveryCode: code }, transfer.fresh.nextHostToken)).idempotent, true);
}

// ---------- no credential in any other response ---------------------------------------------------------------------
for (const view of [await a.read(a.hostToken), await a.read(a.players[0].token), await a.read(randomUUID())]) {
  assert.ok(!/recoveryCode|transferCode|nextRecoveryCode/.test(view.text));
  for (const secret of plaintext) assert.ok(!view.text.includes(secret));
}
const hostRead = ok(await a.read(a.hostToken));
assert.deepEqual(Object.keys(hostRead.recovery), ["configured"]);
assert.equal(ok(await a.read(randomUUID())).hostEpoch, undefined);

// ---------- REC-02: expiry (only with a short transfer lifetime on the server) --------------------------------------
const e = await fixture(5, 0);
const short = ok(await e.send("createHostTransfer", { opId: randomUUID() }, e.hostToken, true));
if (short.expiresAt - Date.now() < 10_000) {
  await new Promise((resolve) => setTimeout(resolve, short.expiresAt - Date.now() + 200));
  assert.equal((await e.host()).transfer, null, "expired transfers disappear from the host view");
  const late = await sendClaim(claimBody(e, "transfer", short.transferCode).body);
  assert.equal(late.status, 403);
  assert.equal(late.data.error, DENIED);
  assert.equal(ok(await e.read(e.hostToken)).as, "host");
  console.log("PASS: recovery API incl. transfer expiry");
} else {
  console.log("PASS: recovery API (transfer expiry skipped: start the server with WEREWOLF_TRANSFER_TTL_MS=1500 to run it)");
}
