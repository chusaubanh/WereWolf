// SPEC-11 Phase C fault injection: no production traffic, only the local server and Playwright routes.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { base, noOverflow, prepareDeck } from "./helpers.mjs";

const output = process.env.WEREWOLF_RELIABILITY_SCREENSHOTS;
if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isRoom = (url) => new URL(url).pathname === "/api/room";

async function call(token, body, code) {
  const res = await fetch(`${base}/api/room${body ? "" : `?code=${code}&game=1`}`, {
    method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-token": token }, body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}
async function fixture(size, composition, deal = true, seated = true) {
  const { data: { code, hostToken } } = await call("", { action: "create", seatCount: size });
  const send = async (action, fields, status = 200, token = hostToken) => {
    const res = await call(token, { action, code, ...fields });
    assert.equal(res.status, status, `${action}: ${JSON.stringify(res.data)}`);
    return res.data;
  };
  const read = (token = hostToken) => call(token, undefined, code).then((res) => res.data);
  const players = Array.from({ length: size }, () => crypto.randomUUID());
  if (seated) for (const [i, token] of players.entries()) await send("seat", { seat: i + 1, name: `Player ${i + 1}` }, 200, token);
  if (deal) await send("deal", await prepareDeck(send, (await read()).room, composition));
  return { code, hostToken, players, send, read };
}
// Moves the first night to the review step through the API, as a host who already previewed would see it.
async function previewNight(game, allowIncomplete = true) {
  const { manualDraft } = await game.read();
  await game.send("manualPreviewNight", { gameNo: 1, gameRevision: 0, draftRevision: manualDraft.revision, allowIncomplete });
}
async function open(game, who, { en = true, width = 1280, height = 900, extra, context } = {}) {
  const page = context ? await context.newPage() : await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
  const storage = who === "host"
    ? { [`masoi:host:${game.code}`]: game.hostToken }
    : { "masoi:device": game.players[who], "masoi:name": `Player ${who + 1}` };
  await page.addInitScript(([entries, lang]) => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
    localStorage.setItem("masoi:language", lang);
    // Every status the page ever showed, one entry per change.
    window.__seen = [];
    const record = () => {
      const conn = document.querySelector("[data-conn]")?.getAttribute("data-conn");
      const save = document.querySelector("[data-save]")?.getAttribute("data-save");
      const now = `${conn}|${save}`;
      if (window.__seen.at(-1) !== now) window.__seen.push(now);
    };
    new MutationObserver(record).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-conn", "data-save"] });
  }, [storage, en ? "en" : "vi"]);
  if (extra) await extra(page);
  const gets = { count: 0 };
  page.on("request", (request) => { if (request.method() === "GET" && isRoom(request.url())) gets.count++; });
  await page.goto(`${base}/${who === "host" ? "host" : "p"}/${game.code}`);
  page.gets = gets;
  return page;
}
const seen = (page) => page.evaluate(() => window.__seen);
const connection = (page) => page.locator("[data-conn]").first().getAttribute("data-conn");
const saveOf = (page) => page.locator("[data-save]").first().getAttribute("data-save");
async function until(read, expected, label, timeout = 30_000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    last = await read();
    if (last === expected) return;
    await sleep(100);
  }
  assert.fail(`${label}: expected ${expected}, last ${last}`);
}
// Makes a dead socket URL part of the room snapshot, as the managed Worker would.
// Adds a socket URL to every room snapshot, as the managed Worker would.
const injectSocket = async (page, url) => page.route((u) => isRoom(u.href), async (route) => {
  if (route.request().method() !== "GET") return route.continue();
  try {
    const res = await route.fetch();
    const data = await res.json();
    if (data.as) data.realtime = { url, ticket: "t", expiresAt: Date.now() + 3_600_000 };
    await route.fulfill({ response: res, json: data });
  } catch {} // the page closed mid-request
});
const withDeadSocket = (url = "ws://127.0.0.1:9/dead") => async (page) => {
  await injectSocket(page, url);
  await page.addInitScript(() => {
    window.__wsTries = 0;
    const Real = window.WebSocket;
    window.WebSocket = class extends Real { constructor(...args) { super(...args); window.__wsTries++; } };
  });
};
async function shot(page, label) {
  assert.ok(await noOverflow(page), `overflow: ${label}`);
  if (output) await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  if (output) await page.screenshot({ path: join(output, `${label}.png`), fullPage: page.viewportSize().width < 541 });
}

const composition = { wolf: 1, seer: 1, guard: 1, villager: 3 };
const results = {};

// NET-01: the socket is unreachable but HTTP works. Polling carries the room, the slow-update note appears, no storm of requests.
async function net01Blocked() {
  const game = await fixture(6, composition);
  const [host, one, two] = await Promise.all([
    open(game, "host", { extra: withDeadSocket() }), open(game, 0, { extra: withDeadSocket() }), open(game, 1, { extra: withDeadSocket() }),
  ]);
  await host.locator(".gm-console").waitFor();
  await Promise.all([one, two].map((page) => page.locator(".role-panel").waitFor()));
  const startGets = [host, one, two].map((page) => page.gets.count);
  await previewNight(game);
  const { manualDraft } = await game.read();
  await game.send("manualPublishNight", { gameNo: 1, gameRevision: 0, draftRevision: manualDraft.revision, opId: crypto.randomUUID() });
  const t0 = Date.now();
  for (const page of [one, two]) await page.locator('.game-phase-badge[data-phase="day"]').waitFor({ timeout: 20_000 });
  await host.locator('[data-pending-event], .gm-day, .game-phase-badge[data-phase="day"]').first().waitFor({ timeout: 20_000 });
  results.pollingSyncMs = Date.now() - t0;
  await sleep(34_000);
  for (const page of [host, one, two]) {
    await page.getByText("Updates are slow (no live connection)").first().waitFor({ timeout: 5_000 });
    const gets = page.gets.count - startGets[[host, one, two].indexOf(page)];
    assert.ok(gets <= 24, `no request storm while the socket is down: ${gets}`); // 2.5 s poll over ~45 s is about 18
    const tries = await page.evaluate(() => window.__wsTries);
    assert.ok(tries >= 2 && tries <= 12, `socket retries back off: ${tries}`);
  }
  await Promise.all([host, one, two].map((page) => page.close()));
}

// NET-01: a burst of duplicate and stale ready/changed signals is one refresh plus one trailing refresh, and the socket heartbeat reconnects.
async function net01Signals() {
  const game = await fixture(4, { wolf: 1, villager: 3 });
  const page = await open(game, 0, {
    extra: async (p) => {
      await p.clock.install();
      await injectSocket(p, "ws://fake.invalid/ws");
      await p.addInitScript(() => {
        window.__socks = [];
        const Real = window.WebSocket;
        class Fake extends EventTarget {
          constructor() { super(); this.readyState = 0; this.sent = []; window.__socks.push(this); setTimeout(() => { this.readyState = 1; this.dispatchEvent(new Event("open")); }, 10); }
          send(data) { this.sent.push(data); }
          close() { if (this.readyState === 3) return; this.readyState = 3; this.dispatchEvent(new Event("close")); }
          say(data) { this.dispatchEvent(new MessageEvent("message", { data: typeof data === "string" ? data : JSON.stringify(data) })); }
        }
        // Only the room socket is faked; the dev server's own hot-reload socket stays real.
        window.WebSocket = function (url, ...rest) { return String(url).includes("fake.invalid") ? new Fake() : new Real(url, ...rest); };
        window.WebSocket.OPEN = 1;
      });
    },
  });
  await page.locator(".role-panel").waitFor({ timeout: 20_000 }).catch(async (e) => { console.error((await page.innerText("body")).slice(0, 500)); throw e; });
  await page.clock.runFor(300);
  await page.waitForFunction(() => window.__socks.length >= 1);
  await sleep(200);
  const before = page.gets.count;
  await page.evaluate(() => {
    const socket = window.__socks.at(-1);
    socket.say({ type: "ready" });
    for (let i = 0; i < 10; i++) socket.say({ type: i % 2 ? "changed" : "ready" });
  });
  await sleep(1_500);
  const burst = page.gets.count - before;
  assert.ok(burst >= 1 && burst <= 2, `11 signals made ${burst} refreshes`);
  assert.equal(await connection(page), "connected");
  // Heartbeat: a ping every 25 s; with no pong two intervals later the socket is dropped and a new one opened.
  await page.clock.runFor(26_000);
  assert.ok((await page.evaluate(() => window.__socks[0].sent)).includes("ping"), "ping sent");
  await page.clock.runFor(60_000);
  await page.waitForFunction(() => window.__socks.length >= 2, null, { timeout: 5_000 });
  // With pongs the socket is kept for a long time.
  const count = await page.evaluate(() => window.__socks.length);
  for (let i = 0; i < 4; i++) {
    await page.clock.runFor(25_000);
    await page.evaluate(() => window.__socks.at(-1).say("pong"));
  }
  assert.equal(await page.evaluate(() => window.__socks.length), count, "answered pings never reconnect");
  await page.close();
}

// NET-02: HTTP goes away for 35 s and comes back. 503s back off, a 429 is honoured, sleep and wake is one refresh.
async function net02Offline() {
  const game = await fixture(6, composition);
  await previewNight(game);
  const host = await open(game, "host");
  const player = await open(game, 0);
  await host.getByRole("button", { name: "Confirm & publish morning" }).waitFor();
  await player.locator(".role-panel").waitFor();
  await host.context().setOffline(true);
  await player.context().setOffline(true);
  await until(() => connection(host), "error", "host offline");
  await until(() => connection(player), "error", "player offline");
  assert.ok(await host.getByRole("button", { name: "Confirm & publish morning" }).isDisabled(), "publish is locked while offline");
  await host.getByText("Data may be out of date").waitFor();
  assert.equal(await player.locator(".role-panel").count(), 1, "the loaded role card stays");
  await shot(host, "offline-check-host");
  await sleep(33_000);
  assert.equal(await host.getByRole("button", { name: "Confirm & publish morning" }).isDisabled(), true);
  await host.context().setOffline(false);
  await player.context().setOffline(false);
  await until(() => connection(host), "connected", "host back", 25_000);
  await until(() => connection(player), "connected", "player back", 25_000);
  const hostSeen = await seen(host);
  assert.ok(hostSeen.some((s) => s.startsWith("error")) && hostSeen.some((s) => s.startsWith("reconnecting")), `offline then reconnecting: ${hostSeen}`);
  await host.getByRole("button", { name: "Confirm & publish morning" }).click();
  await player.locator('.game-phase-badge[data-phase="day"]').waitFor({ timeout: 10_000 });
  const room = await game.read();
  assert.equal(room.gameRevision, 1);
  await Promise.all([host.close(), player.close()]);
}

async function net02Errors() {
  const game = await fixture(4, { wolf: 1, villager: 3 });
  let mode = "ok";
  let failing = 0;
  let limited = 0;
  const host = await open(game, "host", { extra: (p) => p.route((u) => isRoom(u.href), (route) => {
    if (route.request().method() !== "GET") return route.continue();
    if (mode === "503") { failing++; return route.fulfill({ status: 503, json: { error: "Hệ thống tạm bận, thử lại sau ít phút." } }); }
    if (mode === "429") { limited++; mode = "ok"; return route.fulfill({ status: 429, headers: { "Retry-After": "8" }, json: { error: "Bạn thao tác quá nhanh. Thử lại sau 8 giây.", retryAfter: 8 } }); }
    // These checks are about HTTP polling, so a managed backend's socket is taken out of the snapshot.
    return route.fetch().then(async (res) => { const data = await res.json(); delete data.realtime; await route.fulfill({ response: res, json: data }); }, () => {});
  }) });
  await host.locator(".gm-console").waitFor();
  mode = "503";
  await sleep(12_000);
  assert.ok(failing >= 1 && failing <= 6, `503s back off instead of hammering: ${failing} requests in 12 s`);
  assert.equal(await connection(host), "error");
  mode = "ok";
  await until(() => connection(host), "connected", "recovers after 503s", 25_000);
  // 429 with Retry-After: no request until the wait is over.
  const gets = () => host.gets.count;
  await sleep(2_600);
  mode = "429";
  await until(async () => limited, 1, "429 served");
  const at = gets();
  await sleep(6_500);
  assert.equal(gets(), at, "nothing is sent during Retry-After");
  await until(() => connection(host), "connected", "after Retry-After", 15_000);
  // Sleep and wake: nothing while hidden, one refresh when visible again.
  const hide = (hidden) => host.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (value ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await hide(true);
  await sleep(300);
  const asleep = gets();
  await sleep(6_000);
  assert.equal(gets(), asleep, "a hidden tab does not poll");
  await hide(false);
  await sleep(1_000);
  const woke = gets() - asleep;
  assert.ok(woke >= 1 && woke <= 2, `waking made ${woke} refreshes`);
  await host.close();
}

// NET-03: an old response arriving after a newer one must not roll the screen back.
async function net03Order() {
  const game = await fixture(4, { wolf: 1, villager: 3 }, false, false);
  let armed = false;
  let held = false;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const page = await open(game, 0, {
    extra: (p) => p.route((u) => isRoom(u.href), async (route) => {
      if (route.request().method() === "GET" && armed) {
        armed = false;
        const stale = await route.fetch();
        held = true;
        await gate;
        return route.fulfill({ response: stale });
      }
      return route.continue();
    }),
  });
  await page.getByRole("heading", { name: "Choose a seat" }).waitFor();
  armed = true;
  await until(async () => held, true, "stale GET held", 10_000);
  await page.locator(".seat-grid button:not([disabled])").first().click();
  await page.getByRole("button", { name: "Leave seat" }).waitFor();
  release();
  await sleep(1_000);
  assert.equal(await page.getByRole("button", { name: "Leave seat" }).count(), 1, "the late stale answer did not undo the seat");
  assert.equal(await page.getByRole("heading", { name: "Choose a seat" }).count(), 0);
  await page.close();
}

// CON-01: two tabs, one host token. One commit, the other tab is told, nothing is merged silently.
async function con01Tabs() {
  const game = await fixture(6, composition);
  await previewNight(game);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const publish = (page) => page.getByRole("button", { name: "Confirm & publish morning" });
  const one = await open(game, "host", { context });
  await publish(one).waitFor();
  const other = await open(game, "host", { context });
  await publish(other).waitFor();
  await one.getByText("This room is open in another tab.").waitFor();
  await other.getByText("This room is open in another tab.").waitFor();
  await Promise.all([publish(one).click(), publish(other).click()]);
  const conflicts = async () => (await Promise.all([one, other].map((page) => page.getByText("The room changed elsewhere.").count()))).reduce((a, b) => a + b, 0);
  await until(conflicts, 1, "one tab is told to check and redo", 15_000);
  const room = await game.read();
  assert.equal(room.gameRevision, 1, "exactly one commit");
  assert.equal(room.game.log.filter((entry) => entry.phase === "Đêm 1" && entry.kind !== "note").length, 1);
  await context.close();
}

// The publish reaches the server, the answer is lost: "not confirmed", then verified, then saved, with one night in the story.
async function lostPublish() {
  const game = await fixture(6, composition);
  await previewNight(game);
  const before = (await game.read()).publicState.publicRevision;
  let lost = false;
  let slowGets = false;
  const page = await open(game, "host", {
    extra: (p) => p.route((u) => isRoom(u.href), async (route) => {
      const request = route.request();
      if (request.method() === "POST" && request.postDataJSON()?.action === "manualPublishNight" && !lost) {
        lost = true;
        assert.equal((await route.fetch()).status(), 200);
        slowGets = true;
        return route.abort("connectionreset");
      }
      if (slowGets && request.method() === "GET") await sleep(1_200);
      return route.continue();
    }),
  });
  if (process.env.DEBUG_LOST) {
    const t0 = Date.now();
    page.on("request", (r) => isRoom(r.url()) && console.error("req", Date.now() - t0, r.method(), r.postDataJSON()?.action ?? ""));
    page.on("requestfinished", (r) => isRoom(r.url()) && console.error("fin", Date.now() - t0, r.method()));
    page.on("requestfailed", (r) => isRoom(r.url()) && console.error("fail", Date.now() - t0, r.method()));
  }
  await page.getByRole("button", { name: "Confirm & publish morning" }).click();
  await until(() => saveOf(page), "unknown", "unknown save", 5_000);
  await page.getByText("Not confirmed as saved").first().waitFor();
  await shot(page, "unknown-save-check");
  // Terminal state, not a stopwatch: the status must end "saved", and may not settle on anything else while the page is idle.
  await until(async () => {
    const state = await saveOf(page);
    if (state === "unknown" && await page.getByRole("button", { name: "Try again" }).isEnabled().catch(() => false)) assert.fail("settled on unknown with a retry button");
    return state;
  }, "saved", "saved again", 60_000);
  const seenSaves = (await seen(page)).map((s) => s.split("|")[1]);
  assert.ok(seenSaves.includes("unknown") && seenSaves.at(-1) === "saved", `saves: ${seenSaves}`);
  const room = await game.read();
  assert.equal(room.gameRevision, 1);
  assert.equal(room.publicState.publicRevision, before + 1, "one public revision, not two");
  assert.equal(room.game.log.filter((entry) => entry.phase === "Đêm 1" && entry.kind !== "note").length, 1, "one night event");
  await page.close();
}

async function playerRefresh() {
  const game = await fixture(5, { wolf: 1, seer: 1, villager: 3 });
  const page = await open(game, 2);
  await page.locator(".role-panel").waitFor();
  const card = await page.locator(".role-panel").innerText();
  const mine = (await game.read(game.players[2])).myRole;
  await page.reload();
  await page.locator(".role-panel").waitFor();
  assert.equal(await page.locator(".role-panel").innerText(), card);
  assert.equal((await game.read(game.players[2])).myRole, mine);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  assert.ok(!stored.includes("myRole") && !stored.includes(`"${mine}"`), "no role plaintext in localStorage");
  // A device without the token cannot take the seat back or see the card.
  const stranger = await browser.newPage();
  await stranger.addInitScript(([code]) => { localStorage.setItem("masoi:name", "Thief"); localStorage.setItem("masoi:language", "en"); }, [game.code]);
  await stranger.goto(`${base}/p/${game.code}`);
  await stranger.getByText("You don’t have a seat in this round.").waitFor();
  assert.equal(await stranger.locator(".role-panel").count(), 0);
  await Promise.all([page.close(), stranger.close()]);
}

// The room is gone: private state is cleared, polling stops, and the host is offered a new room, never the old code.
async function fatalRoom() {
  const game = await fixture(4, { wolf: 1, villager: 3 });
  const host = await open(game, "host");
  const player = await open(game, 0);
  await host.locator(".gm-console").waitFor();
  await player.locator(".role-panel").waitFor();
  for (const page of [host, player]) {
    await page.route((u) => isRoom(u.href), (route) => route.request().method() === "GET"
      ? route.fulfill({ status: 404, json: { error: "Không tìm thấy phòng. Kiểm tra lại mã." } }) : route.continue());
  }
  // With a live socket polling slows to 15 s, so the next refresh comes from the user coming back to the tab.
  for (const page of [host, player]) await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await host.getByRole("link", { name: "Create a new room" }).waitFor({ timeout: 10_000 }).catch(async (e) => { console.error((await host.innerText("body")).slice(0, 600)); throw e; });
  assert.equal(await host.getByRole("link", { name: "Create a new room" }).getAttribute("href"), "/play");
  assert.equal(await host.locator(".gm-console").count(), 0);
  assert.equal(await host.evaluate((key) => localStorage.getItem(key), `masoi:host:${game.code}`), null, "host token cleared");
  await player.getByText("Room not found. Check the code.").waitFor({ timeout: 10_000 });
  assert.equal(await player.locator(".role-panel").count(), 0, "private card hidden");
  const before = host.gets.count;
  await sleep(6_000);
  assert.equal(host.gets.count, before, "polling stopped");
  await Promise.all([host.close(), player.close()]);
}

// Screenshots: connection lost, reconnecting, not confirmed, conflict, second tab, in both languages at 360, 390 and desktop.
async function screens(label, width, height, en) {
  const t = (vi, english) => (en ? english : vi);
  const publishName = t("Xác nhận & công bố trời sáng", "Confirm & publish morning");
  // Second tab and conflict.
  const tabs = await fixture(6, composition);
  await previewNight(tabs);
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
  let freeze = false;
  const first = await open(tabs, "host", { en, context, extra: (p) => p.route((u) => isRoom(u.href), async (route) => {
    if (route.request().method() === "GET") while (freeze) await sleep(50);
    return route.continue();
  }) });
  await first.getByRole("button", { name: publishName }).waitFor();
  const second = await open(tabs, "host", { en, context });
  await second.getByRole("button", { name: publishName }).waitFor();
  await first.getByText(t("Phòng đang mở ở tab khác.", "This room is open in another tab.")).waitFor();
  await shot(first, `${label}-multi-tab`);
  freeze = true;
  await second.getByRole("button", { name: publishName }).click();
  await until(async () => (await tabs.read()).gameRevision, 1, `${label} second tab committed`, 10_000);
  await first.getByRole("button", { name: publishName }).click();
  await first.getByText(t("Phòng đã thay đổi từ nơi khác.", "The room changed elsewhere.")).waitFor();
  await until(() => saveOf(first), "resync", `${label} resync`, 5_000);
  await shot(first, `${label}-conflict`);
  freeze = false;
  await context.close();

  // Connection lost, reconnecting, not confirmed.
  const game = await fixture(6, composition);
  await previewNight(game);
  let phase = "ok";
  const page = await open(game, "host", {
    width, height, en,
    extra: (p) => p.route((u) => isRoom(u.href), async (route) => {
      const request = route.request();
      if (request.method() === "GET") while (phase === "hold") await sleep(50);
      if (request.method() === "POST" && request.postDataJSON()?.action === "manualPublishNight" && phase === "lose") {
        phase = "lost";
        await route.fetch();
        return route.abort("connectionreset");
      }
      if (request.method() === "GET" && phase === "lost") await sleep(2_000);
      return route.continue();
    }),
  });
  await page.getByRole("button", { name: publishName }).waitFor();
  await page.context().setOffline(true);
  await until(() => connection(page), "error", `${label} offline`);
  await shot(page, `${label}-connection-lost`);
  phase = "hold";
  await page.context().setOffline(false);
  await until(() => connection(page), "reconnecting", `${label} reconnecting`, 5_000).catch(async (e) => { console.error(await seen(page), phase, page.gets.count); throw e; });
  await shot(page, `${label}-reconnecting`);
  phase = "ok";
  await until(() => connection(page), "connected", `${label} back`, 20_000);
  phase = "lose";
  await page.getByRole("button", { name: publishName }).click();
  await until(() => saveOf(page), "unknown", `${label} unknown`, 5_000);
  await shot(page, `${label}-not-confirmed`);
  await until(() => saveOf(page), "saved", `${label} saved`, 15_000);
  await page.close();
}

const shots = output ? [["360", 360, 640], ["390", 390, 844], ["desktop", 1280, 900]].flatMap(([name, w, h]) => [true, false].map((en) => [`${name}-${en ? "en" : "vi"}`, w, h, en])) : [];
const scenarios = { fatalRoom, net01Blocked, net01Signals, net02Offline, net02Errors, net03Order, con01Tabs, lostPublish, playerRefresh };
const only = process.env.ONLY?.split(",");
// Three at a time: the local Worker answers in seconds, not milliseconds, when a dozen browsers hit it at once.
const names = Object.keys(scenarios).filter((name) => !only || only.includes(name));
try {
  for (let i = 0; i < names.length; i += 3) await Promise.all(names.slice(i, i + 3).map((name) => scenarios[name]()));
  if (!only || only.includes("screens")) await Promise.all(shots.map(([label, w, h, en]) => screens(label, w, h, en)));
} finally {
  await browser.close();
}
console.log("PASS: reliability fault injection", JSON.stringify(results));
