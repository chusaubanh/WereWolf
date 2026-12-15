import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { base } from "./helpers.mjs";

const output = process.env.WEREWOLF_EPILOGUE_SHOTS;
const label = process.argv[2] ?? "current";
if (output) mkdirSync(output, { recursive: true });
const { longNames, doubleFace } = JSON.parse(readFileSync("Spec/fixtures/chronicle-v1-handoff.json", "utf8"));
const beats = [longNames.events[0]];
for (let n = 1; n <= 30; n++) {
  beats.push({ phase: { kind: "night", n }, fact: { kind: "morning", deaths: 0 } });
  beats.push({ phase: { kind: "day", n }, fact: { kind: "vote", seat: n === 30 ? 1 : null, voteIndex: 1 } });
}
const long = { ...longNames, events: [...beats, { ...longNames.events.at(-2), phase: { kind: "day", n: 30 } }, longNames.events.at(-1)]
  .map((event, index) => ({ ...event, sequence: index + 1, id: `${longNames.gameId}:${index + 1}` })) };
const browser = await chromium.launch();

async function makePage(viewport, snapshot = long) {
  const context = await browser.newContext({ viewport });
  await context.addInitScript((data) => {
    localStorage.setItem("masoi:language", "en");
    localStorage.setItem("masoi:name", "Fixture observer");
    const request = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const url = new URL(input instanceof Request ? input.url : input, location.href);
      if (url.origin !== location.origin || url.pathname !== "/api/room") return request(input, options);
      if ((options?.method ?? "GET") !== "GET") throw Error("Unexpected Epilogue mutation");
      return Promise.resolve(Response.json(data));
    };
  }, {
    as: "player", status: "dealt", seatCount: snapshot.roster.length, gameNo: snapshot.gameNo,
    seats: {}, mySeat: 1, myName: "Fixture observer", finished: snapshot,
    publicState: {
      gameNo: snapshot.gameNo, publicRevision: snapshot.publicRevision, phase: { kind: "day", n: 30 },
      status: "finished", deadSeats: [], announcement: { kind: "win", winner: snapshot.winner.label },
    },
  });
  return { context, page: await context.newPage() };
}

const href = `${base}/p/ABCD`;
const stats = (numbers) => {
  const sorted = [...numbers].sort((a, b) => a - b);
  return { median: sorted[Math.floor(sorted.length / 2)], p95: sorted[Math.ceil(sorted.length * .95) - 1] };
};
const measure = (page) => page.evaluate(() => {
  const resources = performance.getEntriesByType("resource")
    .filter(({ name }) => new URL(name).pathname.startsWith("/_next/") && new URL(name).pathname.endsWith(".js"));
  const scripts = [...new Map(resources.map((resource) => [resource.name, resource])).values()];
  return { jsUrls: scripts.map(({ name }) => name), transfer: scripts.reduce((total, { transferSize }) => total + transferSize, 0) };
});
const paintAfterClick = (button) => button.evaluate((element) => new Promise((resolve) => {
  const start = performance.now();
  element.click();
  requestAnimationFrame(() => requestAnimationFrame(() => resolve(Math.round(performance.now() - start))));
}));

try {
  const cold = [], warm = [], paint = [], reveal = [], revealAll = [], allJs = new Set();
  for (let run = 0; run < 5; run++) {
    const { page, context } = await makePage({ width: 1440, height: 900 });
    await page.goto(href);
    await page.getByRole("button", { name: "Present", exact: true }).waitFor();
    await page.waitForLoadState("networkidle");
    const first = await measure(page);
    cold.push(first.transfer);
    first.jsUrls.forEach((url) => allJs.add(url));
    await page.reload();
    await page.getByRole("button", { name: "Present", exact: true }).waitFor();
    await page.waitForLoadState("networkidle");
    const second = await measure(page);
    warm.push(second.transfer);
    second.jsUrls.forEach((url) => allJs.add(url));
    for (const tab of ["Story", "Result"]) {
      paint.push(await paintAfterClick(page.getByRole("tab", { name: tab, exact: true })));
    }
    await page.getByRole("button", { name: "Present", exact: true }).click();
    const dialog = page.getByRole("dialog");
    reveal.push(await paintAfterClick(dialog.getByRole("button", { name: "Reveal card · Seat 1", exact: true })));
    revealAll.push(await paintAfterClick(dialog.getByRole("button", { name: "Reveal all", exact: true })));
    await context.close();
  }
  const sizes = await Promise.all([...allJs].map(async (url) => {
    const response = await fetch(url);
    assert.ok(response.ok, url);
    return gzipSync(Buffer.from(await response.arrayBuffer()), { level: 9 }).byteLength;
  }));
  console.log(JSON.stringify({ label, seats: 20, nights: 30, navigationSamples: 5, paintSamples: 10,
    scriptCount: sizes.length, gzipBytes: sizes.reduce((a, b) => a + b, 0), cold: stats(cold), warm: stats(warm),
    clickToPaintMs: stats(paint), revealMs: stats(reveal), revealAllMs: stats(revealAll) }));

  for (const [width, height] of [[1366, 768], [1440, 900], [1920, 1080], [360, 640], [390, 844], [844, 390]]) {
    const { page, context } = await makePage({ width, height }, width === 844 ? doubleFace : long);
    await page.goto(href);
    await page.getByRole("button", { name: "Present", exact: true }).waitFor();
    const personal = await page.locator(".epilogue").evaluate((el) => Math.round(el.getBoundingClientRect().width));
    if (output) await page.screenshot({ path: `${output}/${label}-personal-${width}x${height}.png` });
    if (process.argv.includes("--width-trial") && width >= 1024) {
      const variants = await page.locator(".epilogue").evaluate((el) => {
        const player = el.closest(".player-view");
        const main = el.closest(".wrap");
        player.style.maxWidth = "none";
        const widths = Object.fromEntries([1100, 1200, 1280].map((limit) => {
          main.style.width = `min(100%, ${limit}px)`;
          return [limit, Math.round(el.getBoundingClientRect().width)];
        }));
        player.style.removeProperty("max-width");
        main.style.removeProperty("width");
        return widths;
      });
      console.log(JSON.stringify({ width, height, variants }));
    }
    await page.getByRole("button", { name: "Present", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Reveal all", exact: true }).click();
    await dialog.locator("[data-epilogue-seat] img").first().evaluate((image) => image.decode().catch(() => {}));
    const shared = await dialog.locator("[data-epilogue-seat] img").first().evaluate((image) => {
      const { width, height } = image.getBoundingClientRect();
      return Math.round(Math.min(width, height * 1.5));
    });
    if (output) await page.screenshot({ path: `${output}/${label}-shared-${width}x${height}.png` });
    console.log(JSON.stringify({ label, width, height, personal, sharedArtWidth: shared }));
    await context.close();
  }
} finally {
  await browser.close();
}
