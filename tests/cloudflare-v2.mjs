import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { request as httpRequest } from "node:http";
import { chromium } from "playwright";
import { prepareDeck } from "./helpers.mjs";
import { generateCode, generateToken } from "../lib/recovery-code.ts";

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

const secret = process.env.WEREWOLF_V2_SECRET;
assert.ok(secret, "Set WEREWOLF_V2_SECRET to the secret the Worker and Next server were started with");
const base64url = (value) => Buffer.from(value).toString("base64url");
const mint = (ticketCode, expiresAt = Date.now() + 60_000) => {
  const payload = base64url(JSON.stringify({ c: ticketCode, e: expiresAt, n: randomBytes(16).toString("base64url") }));
  return `${payload}.${createHmac("sha256", secret).update(`werewolf-ws-ticket-v1|${payload}`).digest("base64url")}`;
};

const guestView = await read();
assert.equal(guestView.realtime, undefined, "Guests get no socket ticket");
assert.equal(guestView.realtimeUrl, undefined);
await post({ action: "seat", code, seat: 5, name: "Ticket test" }, playerToken);
const room = await read(playerToken);
assert.ok(room.realtime?.url && room.realtime.ticket, "Seated players get a WebSocket URL and ticket");
assert.equal((await read(hostToken)).realtime?.url, room.realtime.url, "The URL is stable; only the ticket changes");
assert.ok(!room.realtime.url.includes(room.realtime.ticket), "The ticket never appears in the URL");
const wsUrl = new URL(room.realtime.url);
const httpUrl = new URL(wsUrl);
httpUrl.protocol = wsUrl.protocol === "wss:" ? "https:" : "http:";
const withPath = (path, query = "?managed=1") => new URL(path + query, httpUrl).toString();
const bearer = { Authorization: `Bearer ${secret}` };

const privateUrl = new URL(httpUrl);
privateUrl.pathname = privateUrl.pathname.replace(/\/ws$/, "/state");
assert.equal((await fetch(privateUrl)).status, 401, "Raw room state requires service authorization");
assert.equal((await fetch(privateUrl, { headers: { Authorization: "Bearer wrong" } })).status, 401, "Wrong bearer is rejected");
assert.equal((await fetch(privateUrl, { headers: bearer })).status, 200, "Right bearer reads the managed state");
assert.equal((await fetch(privateUrl, { method: "DELETE", headers: bearer })).status, 405);
const health = await (await fetch(withPath("/api/health", ""))).json();
assert.deepEqual(health, { ok: true, service: "werewolf-ws", managedRooms: true });

// Legacy and malformed routes
const legacy = await fetch(withPath(`/api/rooms/${code}/state`, ""));
assert.equal(legacy.status, 410, "Legacy state is gone");
assert.equal((await fetch(withPath(`/api/rooms/ZZZZ/state`, ""))).status, 410, "Legacy never creates rooms");
assert.equal((await rawUpgrade(withPath(`/api/rooms/${code}/ws`, ""))).status, 410, "Legacy WebSocket upgrade is gone");
for (const bad of ["abc", "ABCDE", code.toLowerCase()]) {
  assert.equal((await fetch(withPath(`/api/rooms/${bad}/state`), { headers: bearer })).status, 404, `Malformed code ${bad}`);
}
assert.equal((await fetch(withPath("/api/anything"))).status, 404);
const preflight = await fetch(withPath(`/api/rooms/${code}/state`), { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
assert.equal(preflight.status, 204);
assert.equal(preflight.headers.get("access-control-allow-origin"), null, "No CORS headers on server-only routes");

// WebSocket handshake authorization
const wsPath = withPath(`/api/rooms/${code}/ws`);
assert.equal((await rawUpgrade(wsPath)).status, 401, "No ticket");
assert.equal((await rawUpgrade(wsPath, { protocol: "werewolf-v1, garbage" })).status, 401, "Garbage ticket");
assert.equal((await rawUpgrade(wsPath, { protocol: `werewolf-v1, ${mint(code === "ZZZZ" ? "YYYY" : "ZZZZ")}` })).status, 401, "Ticket for another room");
assert.equal((await rawUpgrade(wsPath, { protocol: `werewolf-v1, ${mint(code, Date.now() - 1000)}` })).status, 401, "Expired ticket");
assert.equal((await rawUpgrade(wsPath, { protocol: `werewolf-v1, ${mint(code, Date.now() + 3_600_000)}` })).status, 401, "Ticket valid for too long");
const [payload, signature] = mint(code).split(".");
const tamperedBytes = Buffer.from(signature, "base64url");
tamperedBytes[0] ^= 1;
const tampered = `${payload}.${tamperedBytes.toString("base64url")}`;
assert.equal((await rawUpgrade(wsPath, { protocol: `werewolf-v1, ${tampered}` })).status, 401, "Tampered signature");
assert.equal((await rawUpgrade(wsPath, { protocol: `werewolf-v1, ${mint(code)}`, origin: "https://evil.example" })).status, 403, "Wrong Origin");
const accepted = await rawUpgrade(wsPath, { protocol: `werewolf-v1, ${mint(code)}`, origin: new URL(base).origin });
assert.equal(accepted.status, 101, "Valid ticket and allowed Origin");
assert.equal(accepted.headers["sec-websocket-protocol"], "werewolf-v1");
accepted.socket.destroy();

// Rate limiter in the Worker
const limiterKey = randomBytes(32).toString("hex");
const limit = (fields, headers = bearer) => fetch(withPath("/api/limits"), { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(fields) });
assert.equal((await limit({ key: limiterKey, limit: 2, windowSec: 2 }, {})).status, 401);
assert.equal((await limit({ key: "short", limit: 2, windowSec: 2 })).status, 400);
assert.equal((await limit({ key: limiterKey, limit: 0, windowSec: 2 })).status, 400);
assert.equal((await limit({ key: limiterKey, limit: 2, windowSec: 4000 })).status, 400);
const first = await (await limit({ key: limiterKey, limit: 2, windowSec: 2 })).json();
assert.deepEqual([first.ok, first.remaining], [true, 1]);
assert.equal((await (await limit({ key: limiterKey, limit: 2, windowSec: 2 })).json()).remaining, 0);
const blocked = await (await limit({ key: limiterKey, limit: 2, windowSec: 2 })).json();
assert.equal(blocked.ok, false);
assert.ok(blocked.retryAfter >= 1 && blocked.retryAfter <= 2, `retryAfter ${blocked.retryAfter}`);
await new Promise((resolve) => setTimeout(resolve, 2300));
assert.equal((await (await limit({ key: limiterKey, limit: 2, windowSec: 2 })).json()).ok, true, "A new window starts after expiry");
assert.equal((await fetch(privateUrl, { headers: bearer })).status, 200, "Limiter alarms never touch room state");

function rawUpgrade(target, { protocol, origin } = {}) {
  return new Promise((resolve, reject) => {
    const request = httpRequest(target, {
      headers: {
        Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": randomBytes(16).toString("base64"),
        ...(protocol && { "Sec-WebSocket-Protocol": protocol }), ...(origin && { Origin: origin }),
      },
    });
    request.on("upgrade", (response, socket) => resolve({ status: response.statusCode, headers: response.headers, socket }));
    request.on("response", (response) => { response.resume(); resolve({ status: response.statusCode, headers: response.headers }); });
    request.on("error", reject);
    request.end();
  });
}

const socket = new WebSocket(room.realtime.url, ["werewolf-v1", room.realtime.ticket]);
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

  const reason = "Synthetic correction visibility check";
  const wolfCall = initial.nightConsole.steps.find((step) => step.id === "wolf");
  const outsideBefore = { ...outside, realtime: undefined };
  const command = async (kind, fields = {}) => {
    const current = await read(hostToken);
    return gm("manualConsole", { gameRevision: current.gameRevision, draftRevision: current.manualDraft.revision,
      opId: randomUUID(), command: { kind, instance: wolfCall.instance, ...fields } });
  };
  await command("record", { targets: [find("villager")] });
  await command("acknowledge");
  await command("decline", { reason });
  assert.ok((await read(hostToken)).nightConsole.corrections.some((entry) => entry.reason === reason));
  assert.deepEqual({ ...(await read(playerToken)), realtime: undefined }, outsideBefore, "Correction leaves player API projection unchanged");

  const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });
  try {
    const page = await browser.newPage();
    await page.addInitScript((token) => {
      localStorage.setItem("masoi:device", token);
      localStorage.setItem("masoi:name", "V2 test");
    }, playerToken);
    await page.goto(`${base}/p/${code}`);
    await page.locator(".role-panel").waitFor();
    const dom = await page.locator("body").innerHTML();
    assert.ok(!dom.includes(reason) && !dom.includes(hostToken), "Player DOM contains neither correction nor host credential");
    assert.equal(await page.locator(".gm-console, .gm-feedback, .gm-audit").count(), 0);
    assert.deepEqual(messages, [], "Private record, acknowledge and correction send no player WS frames");
  } finally {
    await browser.close();
  }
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
  const stable = async (token) => ({ ...(await read(token)), realtime: undefined }); // the ticket changes on every read
  const beforeImmunity = await stable(playerToken);
  const immune = await review(find("idiot"));
  await gm("manualPublishDay", immune);
  await assertQuiet();
  assert.deepEqual(await stable(playerToken), beforeImmunity, "A survived execution does not disclose its target or effect");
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
  const currentPublication = (await read(playerToken)).finished;
  assert.equal(currentPublication.roster.length, 5);
  assert.equal(currentPublication.publication, "published");
  assert.equal((await read()).finished, undefined);
  // The Worker local test owns this synthetic room. Use its service API to exercise
  // old on-disk shapes across the actual Next GET projection and publication gate.
  if (process.env.WEREWOLF_TEST_LEGACY_STORAGE === "1") {
    assert.equal(new URL(base).hostname, "127.0.0.1");
    assert.equal(privateUrl.hostname, "127.0.0.1");
    const readRaw = async () => (await (await fetch(privateUrl, { headers: bearer })).json()).raw;
    const replace = async (previous, value) => {
      const next = JSON.stringify(value);
      const response = await fetch(privateUrl, {
        method: "PUT", headers: { ...bearer, "content-type": "application/json" },
        body: JSON.stringify({ previous, next, notify: false }),
      });
      assert.equal(response.status, 200);
      return next;
    };
    const originalRaw = await readRaw();
    const originalRoom = JSON.parse(originalRaw);
    const { chronicle, finished: stored, ...oldRoom } = originalRoom;
    assert.equal(chronicle.gameId, currentPublication.gameId);
    const { schemaVersion, gameId, startedAt, coverageDetail, publication, ...oldRecap } = stored;
    oldRecap.events = oldRecap.events.map((event) => ({ ...event, id: `${oldRecap.gameNo}:${event.sequence}` }));
    let updatedRaw = await replace(originalRaw, { ...oldRoom, finished: oldRecap });
    const legacy = (await read(playerToken)).finished;
    assert.equal(legacy.publication, "legacy");
    assert.equal(legacy.gameId, undefined);
    assert.deepEqual(legacy.roster, currentPublication.roster);
    assert.deepEqual(legacy.events, oldRecap.events);
    updatedRaw = await replace(updatedRaw, { ...oldRoom, finished: { ...oldRecap, publication: "preview", events: [] } });
    const fallback = (await read(playerToken)).finished;
    assert.equal(fallback.publication, "legacy");
    assert.equal(fallback.coverage, "partial");
    assert.ok(fallback.events.length > 0);
    assert.deepEqual((await read(playerToken)).finished, fallback);
    assert.equal(await readRaw(), updatedRaw, "GET never backfills an identity or rewrites a legacy room");
    updatedRaw = await replace(updatedRaw, { ...oldRoom, finished: {
      ...oldRecap, schemaVersion: 999, publication: "published", events: [{ fact: { kind: "future", secret: "synthetic private field" } }],
    } });
    assert.deepEqual((await read(playerToken)).finished, fallback, "unsupported stored versions use the legacy fallback without projecting their facts");
    const privateValue = "fixture-private-value";
    const corruptions = [
      { ...stored, hostToken: privateValue },
      { ...stored, roster: stored.roster.map((entry, i) => i === 0 ? { ...entry, token: privateValue } : entry) },
      { ...stored, events: stored.events.map((event, i) => i === 1 ? { ...event, fact: { kind: "death", seat: 99, cause: "Bị treo cổ" } } : event) },
      { ...stored, events: stored.events.map((event, i) => i === 1 ? { ...event, fact: { ...event.fact, note: privateValue } } : event) },
      { ...stored, winner: { ...stored.winner, label: privateValue } },
      { ...stored, startedAt: stored.startedAt - 1 },
      { ...stored, roster: null },
      { ...oldRecap, winner: { ...oldRecap.winner, secret: privateValue } },
    ];
    for (const malformed of corruptions) {
      updatedRaw = await replace(updatedRaw, { ...originalRoom, finished: malformed });
      for (const token of [playerToken, hostToken]) {
        const projection = await read(token);
        assert.deepEqual(projection.finished, fallback);
        assert.ok(!JSON.stringify(projection).includes(privateValue));
      }
      const retry = await gm("manualPublishFinish", { gameRevision: staged.gameRevision, opId: "finish-v2" });
      assert.ok(retry.idempotent);
      assert.deepEqual(retry.finished, fallback);
      assert.equal(await readRaw(), updatedRaw);
    }
    await replace(updatedRaw, originalRoom);
    assert.deepEqual((await read(playerToken)).finished, currentPublication);

    const { transferCode } = await gm("createHostTransfer", { opId: randomUUID() });
    const withTransfer = await readRaw();
    const expiringRoom = JSON.parse(withTransfer);
    await replace(withTransfer, { ...expiringRoom, transfer: { ...expiringRoom.transfer, expiresAt: Date.now() - 1 } });
    assert.equal((await read(hostToken)).transfer, null);
    const late = await fetch(api, {
      method: "POST", headers: { "content-type": "application/json", "x-token": randomUUID() },
      body: JSON.stringify({
        action: "claimHostTransfer", code, transferCode, opId: randomUUID(),
        nextHostToken: generateToken(), nextRecoveryCode: generateCode(),
      }),
    });
    assert.equal(late.status, 403);
    assert.deepEqual(await late.json(), { error: "Mã không đúng hoặc đã hết hạn." });
    assert.equal((await read(hostToken)).as, "host");
    await gm("cancelHostTransfer", { opId: randomUUID() });
  }
  const reset = expectMessage("changed");
  await gm("rematch", { gameRevision: staged.gameRevision + 1, opId: "rematch-v2" });
  assert.deepEqual(await reset, { type: "changed" });
  assert.equal((await read(playerToken)).finished, undefined);
  assert.equal((await read(playerToken)).status, "lobby");
  console.log("PASS: V2 private drafts and review, minimal WebSocket invalidation, verified recap access and rematch");
} finally {
  socket.close();
}
