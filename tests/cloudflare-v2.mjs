import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prepareDeck } from "./deck-fixture.mjs";

const base = process.env.WEREWOLF_TEST_URL ?? "http://127.0.0.1:3267";
const api = new URL("/api/room", base);

async function post(body, token = "") {
  const response = await fetch(api, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-token": token },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, 200);
  return response.json();
}

const { code, hostToken } = await post({ action: "create", seatCount: 5 });
api.searchParams.set("code", code);
api.searchParams.set("game", "1");
const playerToken = randomUUID();

async function read(token = "") {
  const response = await fetch(api, { headers: { "x-token": token } });
  assert.equal(response.status, 200);
  return response.json();
}

const room = await read();
assert.ok(room.realtimeUrl, "V2 provides a WebSocket URL");
const privateUrl = new URL(room.realtimeUrl);
privateUrl.protocol = privateUrl.protocol === "wss:" ? "https:" : "http:";
privateUrl.pathname = privateUrl.pathname.replace(/\/ws$/, "/state");
const privateResponse = await fetch(privateUrl);
assert.equal(privateResponse.status, 401, "Raw room state requires service authorization");

const socket = new WebSocket(room.realtimeUrl);
function expectMessage(type) {
  return new Promise((resolve, reject) => {
    const listener = (event) => {
      const data = JSON.parse(event.data);
      if (data.type !== type) return;
      socket.removeEventListener("message", listener);
      clearTimeout(timer);
      resolve(data);
    };
    const timer = setTimeout(() => {
      socket.removeEventListener("message", listener);
      reject(new Error(`Missing WebSocket message: ${type}`));
    }, 10_000);
    socket.addEventListener("message", listener);
  });
}

try {
  assert.deepEqual(await expectMessage("ready"), { type: "ready" });
  const changed = expectMessage("changed");
  await post({ action: "seat", code, seat: 1, name: "V2 test" }, playerToken);
  assert.deepEqual(await changed, { type: "changed" }, "Socket does not send the room snapshot");
  const host = await read(hostToken);
  assert.equal(host.seats["1"], "V2 test");
  const player = await read(playerToken);
  assert.equal(player.mySeat, 1);
  assert.equal("hostToken" in player || "roles" in player, false);

  for (let seat = 2; seat <= 5; seat++) {
    const ready = expectMessage("changed");
    await post({ action: "seat", code, seat, name: `V2 test ${seat}` }, randomUUID());
    await ready;
  }
  const gm = (action, fields) => post({ action, code, gameNo: 1, ...fields }, hostToken);
  const deckMessages = [];
  const captureDeck = ({ data }) => deckMessages.push(JSON.parse(data));
  socket.addEventListener("message", captureDeck);
  const deck = await prepareDeck(gm, (await read(hostToken)).room, { wolf: 1, idiot: 1, villager: 3 });
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.deepEqual(deckMessages, [{ type: "changed" }], "A saved deck notifies clients without broadcasting its contents");
  const lobbyPlayer = await read(playerToken);
  assert.equal(lobbyPlayer.lobbyDeck, undefined);
  assert.deepEqual(lobbyPlayer.lobbySettings.config.plannedRoleCounts, { wolf: 1, idiot: 1, villager: 3 });
  assert.equal((await read()).lobbySettings, undefined);
  socket.removeEventListener("message", captureDeck);
  const dealt = expectMessage("changed");
  await gm("deal", deck);
  assert.deepEqual(await dealt, { type: "changed" });
  const initial = await read(hostToken);
  const find = (role) => Number(Object.keys(initial.room.roles).find((id) => initial.room.roles[id] === role));
  let messages = [];
  const record = ({ data }) => messages.push(JSON.parse(data));
  socket.addEventListener("message", record);
  const privateCall = initial.nightConsole.steps[0];
  const secretCommand = { gameRevision: initial.gameRevision, draftRevision: initial.manualDraft.revision,
    opId: "private-wake", command: { kind: "open", instance: privateCall.instance } };
  const savedCall = await gm("manualConsole", secretCommand);
  assert.equal((await gm("manualConsole", secretCommand)).draft.revision, savedCall.draft.revision);
  const outside = await read(playerToken);
  assert.equal(outside.nightConsole, undefined);
  assert.equal(outside.manualDraft, undefined);
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.deepEqual(messages, [], "Private console commands never notify Mortals over WebSocket");
  async function dawn() {
    const current = await read(hostToken);
    const fields = { gameRevision: current.gameRevision, draftRevision: current.manualDraft.revision };
    await gm("manualPreviewNight", { ...fields, allowIncomplete: true });
    const published = expectMessage("changed");
    await gm("manualPublishNight", fields);
    await published;
    messages = [];
  }
  async function review(seat) {
    const { gameRevision } = await read(hostToken);
    const { draft } = await gm("manualSaveDay", { gameRevision, draftRevision: 0, decision: { kind: "direct", seat } });
    const fields = { gameRevision, draftRevision: draft.revision };
    const { review: { reference } } = await gm("manualPreviewDay", fields);
    return { ...fields, reference, opId: reference };
  }
  async function assertQuiet() {
    await new Promise((resolve) => setTimeout(resolve, 250));
    assert.deepEqual(messages, [], "Socket should stay quiet while the public projection is unchanged");
  }

  await dawn();
  const beforeImmunity = await read(playerToken);
  const immune = await review(find("idiot"));
  await gm("manualPublishDay", immune);
  await assertQuiet();
  assert.deepEqual(await read(playerToken), beforeImmunity, "A survived execution does not disclose its target or effect");
  const next = expectMessage("changed");
  await gm("manualStartNight", { gameRevision: (await read(hostToken)).gameRevision });
  await next;
  await dawn();

  const execution = await review(find("wolf"));
  await assertQuiet();
  const eliminated = expectMessage("changed");
  await gm("manualPublishDay", execution);
  assert.deepEqual(await eliminated, { type: "changed" });
  assert.deepEqual((await read(playerToken)).publicState.announcement, { kind: "deaths", deadSeats: [find("wolf")] });
  messages = [];
  await gm("manualPublishDay", execution);
  await assertQuiet();
  const staged = await read(hostToken);
  assert.ok(staged.finishReview);
  assert.equal((await read(playerToken)).finished, undefined);
  await assertQuiet();
  const finished = expectMessage("changed");
  await gm("manualPublishFinish", { gameRevision: staged.gameRevision, opId: "finish-v2" });
  assert.deepEqual(await finished, { type: "changed" });
  assert.equal((await read(playerToken)).finished.roster.length, 5);
  assert.equal((await read()).finished, undefined);
  const reset = expectMessage("changed");
  await gm("rematch", { gameRevision: staged.gameRevision + 1, opId: "rematch-v2" });
  assert.deepEqual(await reset, { type: "changed" });
  assert.equal((await read(playerToken)).finished, undefined);
  assert.equal((await read(playerToken)).status, "lobby");
  console.log("PASS: V2 private drafts and review, minimal WebSocket invalidation, verified recap access and rematch");
} finally {
  socket.close();
}
