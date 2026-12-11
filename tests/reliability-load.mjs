// SPEC-11 Gate C measurement, not a pass/fail test: 20 player pages and a host against the server at WEREWOLF_TEST_URL.
// Prints time-to-sync after HTTP comes back and host mutation latency. Run on the backend you want to describe.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { base, prepareDeck } from "./helpers.mjs";

const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const latencies = [];
async function call(token, body, code) {
  const started = performance.now();
  const res = await fetch(`${base}/api/room${body ? "" : `?code=${code}&game=1`}`, {
    method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-token": token }, body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (body && res.ok && !["seat", "create"].includes(body.action)) latencies.push(performance.now() - started);
  return { status: res.status, data };
}
const percentile = (values, p) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.ceil(p * values.length) - 1)];

async function room() {
  const { data: { code, hostToken } } = await call("", { action: "create", seatCount: 20 });
  const send = async (action, fields) => { const r = await call(hostToken, { action, code, ...fields }); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; };
  const players = Array.from({ length: 20 }, () => crypto.randomUUID());
  for (const [i, token] of players.entries()) assert.equal((await call(token, { action: "seat", code, seat: i + 1, name: `P${i + 1}` })).status, 200);
  const read = () => call(hostToken, undefined, code).then((r) => r.data);
  await send("deal", await prepareDeck(send, (await read()).room, { wolf: 3, guard: 1, seer: 1, villager: 15 }));
  return { code, hostToken, players, send, read };
}

async function trial(label, restore) {
  const game = await room();
  const pages = await Promise.all(game.players.map(async (token, i) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 800 }, reducedMotion: "reduce" });
    await page.addInitScript(([device, name]) => {
      localStorage.setItem("masoi:device", device);
      localStorage.setItem("masoi:name", name);
      window.__dayAt = null;
      new MutationObserver(() => { if (window.__dayAt == null && document.querySelector('.game-phase-badge[data-phase="day"]')) window.__dayAt = Date.now(); })
        .observe(document, { subtree: true, childList: true, attributes: true });
    }, [token, `P${i + 1}`]);
    await page.goto(`${base}/p/${game.code}`);
    await page.locator(".role-panel").waitFor({ timeout: 60_000 });
    return page;
  }));
  const { manualDraft } = await game.read();
  await game.send("manualPreviewNight", { gameNo: 1, gameRevision: 0, draftRevision: manualDraft.revision, allowIncomplete: true });
  const dayOf = (page) => page.evaluate(() => window.__dayAt);
  const t0 = await restore.down(pages);
  await game.send("manualPublishNight", { gameNo: 1, gameRevision: 0, draftRevision: manualDraft.revision, opId: crypto.randomUUID() });
  await sleep(2_000); // the update happened while every client was cut off
  assert.equal((await Promise.all(pages.map(dayOf))).filter(Boolean).length, 0, "nobody saw it while cut off");
  const restored = await restore.up(pages);
  const end = Date.now() + 60_000;
  let times = [];
  while (Date.now() < end) {
    times = (await Promise.all(pages.map(dayOf))).map((at) => (at ? at - restored : null));
    if (times.every((value) => value != null)) break;
    await sleep(100);
  }
  const done = times.filter((value) => value != null).sort((a, b) => a - b);
  console.log(JSON.stringify({ trial: label, clients: pages.length, synced: done.length, p50Ms: percentile(done, 0.5), p95Ms: percentile(done, 0.95), maxMs: done.at(-1),
    within5sPercent: Math.round((100 * done.filter((value) => value <= 5_000).length) / pages.length), cutOffMs: restored - t0 }));
  await Promise.all(pages.map((page) => page.close()));
  return game;
}

// Trial A: the network returns (online event). Trial B: the server answers 503 for 15 s and then recovers, with no browser event at all.
const offline = { down: async (pages) => { await Promise.all(pages.map((p) => p.context().setOffline(true))); await sleep(1_500); return Date.now(); },
  up: async (pages) => { await Promise.all(pages.map((p) => p.context().setOffline(false))); return Date.now(); } };
let outage = false;
const server = { down: async (pages) => {
  await Promise.all(pages.map((p) => p.route((u) => new URL(u.href).pathname === "/api/room", (route) => outage && route.request().method() === "GET"
    ? route.fulfill({ status: 503, json: { error: "x" } }) : route.continue())));
  outage = true;
  await sleep(1_500);
  return Date.now();
}, up: async () => { await sleep(13_500); outage = false; return Date.now(); } };
const game = await trial("A network back (online event)", offline);
await trial("B server 503 for 15 s, no browser event", server);

// Host mutation latency over a real run: notes are real committed mutations with receipts.
let revision = (await game.read()).gameRevision;
for (let i = 0; i < 60; i++) revision = (await game.send("manualOverride", { gameNo: 1, gameRevision: revision, opId: crypto.randomUUID(), override: { kind: "note", reason: `note ${i}` } })).gameRevision;
console.log(JSON.stringify({ hostMutations: latencies.length, p50Ms: Math.round(percentile(latencies, 0.5)), p95Ms: Math.round(percentile(latencies, 0.95)), maxMs: Math.round(Math.max(...latencies)) }));
await browser.close();
