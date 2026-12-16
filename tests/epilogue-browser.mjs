import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { base, noOverflow, openPage } from "./helpers.mjs";

const output = process.env.WEREWOLF_EPILOGUE_SHOTS;
if (output) mkdirSync(output, { recursive: true });
const fixtures = JSON.parse(readFileSync("Spec/fixtures/chronicle-v1-handoff.json", "utf8"));
const browser = await chromium.launch();
const language = { "masoi:language": "en", "masoi:name": "Fixture observer" };
const readPattern = "**/api/room?code=*";

function response(snapshot) {
  return {
    as: "player", status: "dealt", seatCount: snapshot.roster.length, gameNo: snapshot.gameNo,
    seats: {}, mySeat: 1, myName: "Fixture observer", finished: snapshot,
    publicState: {
      gameNo: snapshot.gameNo, publicRevision: snapshot.publicRevision, phase: { kind: "day", n: 1 },
      status: "finished", deadSeats: [], announcement: { kind: "win", winner: snapshot.winner.label },
    },
  };
}

async function fixture(snapshot, viewport, storage = language, waiting = false) {
  const page = await openPage(browser, viewport, storage);
  const reads = { total: 0, mutations: 0, result: response(snapshot) };
  if (waiting) reads.result = { ...reads.result, status: "lobby", publicState: null, finished: undefined };
  await page.route(readPattern, async (route) => {
    assert.equal(route.request().method(), "GET");
    reads.total++;
    await route.fulfill({ json: reads.result });
  });
  await page.route("**/api/room", async (route) => {
    reads.mutations++;
    await route.abort();
  });
  await page.goto(`${base}/p/ABCD`);
  return { page, reads };
}

const screenshot = (page, name) => output ? page.screenshot({ path: `${output}/${name}.png`, fullPage: true }) : undefined;
try {
  if (process.argv.includes("--baseline")) {
    const { page } = await fixture(fixtures.longNames, { width: 390, height: 844 });
    await page.getByRole("heading", { name: "All role cards revealed" }).waitFor();
    await screenshot(page, "before-personal-390");
  } else {
    for (const [i, [key, snapshot]] of Object.entries(fixtures).entries()) {
      const viewports = [[360,640], [390,844], [768,1024], [1366,650], [1440,900], [1920,1080], [844,390]];
      const [width, height] = viewports[i % viewports.length];
      const { page } = await fixture(snapshot, { width, height });
      if (key === "legacy") {
        await page.getByRole("heading", { name: "All role cards revealed" }).waitFor();
        assert.equal(await page.getByRole("button", { name: "Present", exact: true }).count(), 0);
      } else {
        const verdict = page.locator(".epilogue h1");
        await verdict.waitFor();
        assert.doesNotMatch(await verdict.innerText(), /^\p{Extended_Pictographic}/u, key);
        assert.equal(await verdict.locator('svg[aria-hidden="true"]').count(), 1, key);
        await page.getByRole("button", { name: "Summary and next game", exact: true }).click();
        if (width >= 1024) assert.equal(Math.round((await page.locator(".epilogue").boundingBox()).width), 1208);
        await page.getByRole("heading", { name: "Another Night Awaits" }).waitFor();
        await page.getByRole("tab", { name: "Role cards", exact: true }).click();
        assert.equal(await page.locator("[data-epilogue-seat]").count(), Math.min(10, snapshot.roster.length), key);
        if (key === "doubleFace") assert.equal(await page.locator(".recap-hand img").count(), 14);
        await page.getByRole("tab", { name: "Highlights", exact: true }).click();
        if (key === "missing") await page.getByText("No highlights were recorded.", { exact: true }).waitFor();
        if (key === "identityChanges") {
          await page.getByRole("button", { name: "See the story", exact: true }).first().click();
          await page.locator("[data-epilogue-story] li[id]").first().waitFor();
        }
      }
      assert.ok(await noOverflow(page), key);
      await page.close();
    }

    for (const [width, height] of [[390,844], [1920,1080], [844,390]]) {
      const snapshot = width === 844 ? fixtures.doubleFace : fixtures.longNames;
      const { page, reads } = await fixture(snapshot, { width, height });
      if (width === 1920) await page.emulateMedia({ reducedMotion: "no-preference" });
      const present = page.getByRole("button", { name: "Present", exact: true });
      await present.waitFor();
      await screenshot(page, `after-personal-${width}`);
      await present.click();
      const dialog = page.getByRole("dialog", { name: "Present the epilogue" });
      await dialog.waitFor();
      const tab = dialog.getByRole("tab", { name: "Role cards", exact: true });
      assert.ok((await tab.boundingBox()).height >= 44);
      await tab.focus();
      await page.keyboard.press("ArrowRight");
      await dialog.getByRole("heading", { name: "The story of this game" }).waitFor();
      await tab.click();
      const reveal = dialog.getByRole("button", { name: "Reveal card · Seat 1", exact: true });
      const name = fixtures.longNames.roster[0].displayName;
      assert.ok(!(await dialog.textContent()).includes(name));
      if (width === 1920) {
        const flipSeconds = await reveal.evaluate((button) => new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error("The card did not animate")), 1000);
          button.closest("li").addEventListener("animationstart", (event) => {
            clearTimeout(timeout);
            resolve(parseFloat(getComputedStyle(event.target).animationDuration));
          }, { once: true });
          button.click();
        }));
        assert.equal(flipSeconds, .24);
        await dialog.evaluate((el) => [2, 3, 4].forEach((seat) => el.querySelector(`[data-epilogue-seat="${seat}"] button`).click()));
        assert.equal(await dialog.locator("[data-epilogue-seat] figure").count(), 4);
      } else {
        await reveal.focus();
        await page.keyboard.press("Enter");
        const face = dialog.locator('[data-epilogue-seat="1"] [data-flipping]');
        assert.equal(await face.evaluate((el) => getComputedStyle(el).animationName), "none");
      }
      assert.equal(await reveal.count(), 0);
      await dialog.getByRole("button", { name: "Reveal all", exact: true }).click();
      assert.equal(await dialog.locator("[data-epilogue-seat]").count(), 6);
      assert.equal(await dialog.locator("[data-flipping]").count(), 0);
      assert.equal(await dialog.getByText(`Page 1 / ${Math.ceil(snapshot.roster.length / 6)}`).count(), 1);
      assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
      if (width === 844 || width === 1920) {
        const lastVisibleSeat = width === 844 ? 3 : 6;
        assert.ok(await dialog.evaluate((el, seat) =>
          el.querySelector(`[data-epilogue-seat="${seat}"]`).getBoundingClientRect().bottom <= el.getBoundingClientRect().bottom,
        lastVisibleSeat), `Cards fit from the top of the ${width}px presentation`);
      }
      if (width === 844) {
        assert.equal(await dialog.locator(".recap-hand img").count(), 12);
        const bounds = await dialog.evaluate(el => {
          const box = el.getBoundingClientRect();
          return [...el.querySelectorAll("[data-epilogue-seat]")].slice(0,3).map(card => {
            const rect = card.getBoundingClientRect();
            return { top: rect.top - box.top, bottom: box.bottom - rect.bottom };
          });
        });
        assert.equal(bounds.length,3);
        assert.ok(bounds.every(card => card.top >= 0 && card.bottom >= 0));
        console.log("Double Face 844x390 clearance", JSON.stringify(bounds));
        if (output) await page.screenshot({ path: output + "/landscape-844x390.png" });
        const roleUrls = await dialog.locator("[data-epilogue-seat='1'] img").evaluateAll((images) =>
          images.map((image) => new URL(image.src).searchParams.get("url") ?? new URL(image.src).pathname));
        assert.deepEqual(roleUrls, snapshot.roster[0].hand.map((id) => `/roles/${id}.webp`));
      } else assert.equal(await dialog.getByText("Did not win", { exact: true }).count(), 1);
      await screenshot(page, `after-shared-${width}`);
      await dialog.getByRole("button", { name: "Next page" }).click();
      await dialog.getByText(`Page 2 / ${Math.ceil(snapshot.roster.length / 6)}`).waitFor();
      await dialog.getByRole("button", { name: "Show player names" }).click();
      await dialog.getByText(snapshot.roster[6].displayName, { exact: false }).waitFor();
      if (width === 1920) {
        await dialog.getByRole("button", { name: "Fullscreen" }).click();
        await page.waitForFunction(() => document.fullscreenElement?.tagName === "DIALOG"
          || document.querySelector("dialog[open] [role='status']")?.textContent?.includes("Fullscreen is unavailable"));
        if (await page.evaluate(() => Boolean(document.fullscreenElement))) {
          await dialog.getByRole("button", { name: "Fullscreen" }).click();
          await page.waitForFunction(() => !document.fullscreenElement);
        }
      }
      await page.evaluate(() => Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: false }));
      await dialog.getByRole("button", { name: "Fullscreen" }).click();
      await dialog.getByText("Fullscreen is unavailable.", { exact: false }).waitFor();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert.equal(await present.evaluate((el) => el === document.activeElement), true);
      await page.addStyleTag({ content: "html { font-size: 200%; }" });
      assert.ok(await noOverflow(page));
      assert.equal(reads.mutations, 0);
      await page.close();
    }

    const { page, reads } = await fixture(fixtures.longNames, { width: 360, height: 640 }, { "masoi:name": "Người xem" });
    await page.getByRole("button", { name: "Tóm tắt và ván mới", exact: true }).waitFor();
    const vietnameseVerdict = page.getByRole("heading", { name: "Phe Dân làng thắng!", exact: true });
    assert.match(await vietnameseVerdict.evaluate((element) => getComputedStyle(element).fontFamily), /Manrope Variable/);
    await screenshot(page, "verdict-360-vi");
    await page.getByText("6 phút", { exact: true }).waitFor();
    const controls = page.getByRole("tab", { name: "Lá bài", exact: true });
    await controls.click();
    await page.getByRole("button", { name: "Chi tiết nhân vật", exact: true }).first().click();
    await page.getByRole("dialog", { name: "Chi tiết nhân vật", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Chi tiết nhân vật", exact: true }).waitFor({ state: "hidden" });
    reads.result = { ...reads.result, status: "lobby", publicState: null, finished: undefined };
    await page.getByRole("button", { name: "Về ván hiện tại" }).waitFor({ timeout: 12_000 });
    assert.equal(await controls.getAttribute("aria-selected"), "true");
    await page.getByRole("button", { name: "Về ván hiện tại" }).click();
    await page.getByRole("heading", { name: "Sảnh chờ chia bài" }).waitFor();
    assert.equal(await controls.count(), 0);
    assert.equal(reads.mutations, 0);
    await page.close();

    const recycled = await fixture(fixtures.longNames, { width: 360, height: 640 });
    await recycled.page.getByRole("button", { name: "Present", exact: true }).waitFor();
    recycled.reads.result = { ...recycled.reads.result, mySeat: null, gameNo: 0, status: "lobby", publicState: null, finished: undefined };
    await recycled.page.getByRole("heading", { name: "Choose a seat", exact: true }).waitFor({ timeout: 12_000 });
    assert.equal(await recycled.page.locator(".epilogue").count(), 0);
    await recycled.page.close();

    const long = structuredClone(fixtures.longNames);
    const { events } = long;
    const beats = [events[0]];
    for (let n = 1; n <= 30; n++) {
      beats.push({ phase: { kind: "night", n }, fact: { kind: "morning", deaths: 0 } });
      beats.push({ phase: { kind: "day", n }, fact: { kind: "vote", seat: n < 30 ? null : 1, voteIndex: 1 } });
    }
    beats.push({ ...events.at(-2), phase: { kind: "day", n: 30 } }, events.at(-1));
    long.events = beats.map((event, index) => ({ ...event, sequence: index + 1, id: `${long.gameId}:${index + 1}` }));
    const perf = await fixture(long, { width: 390, height: 844 }, language, true);
    const bytes = () => perf.page.evaluate(() => performance.getEntriesByType("resource")
      .filter((entry) => entry.name.includes("/_next/") && entry.name.endsWith(".js"))
      .reduce((total, entry) => total + entry.encodedBodySize, 0));
    await perf.page.getByRole("heading", { name: "Waiting for the deal", exact: true }).waitFor();
    const lobbyJs = await bytes();
    perf.reads.result = response(long);
    // Rematch advances gameNo on deal. Start the synthetic publication in a new game.
    perf.reads.result.gameNo++;
    perf.reads.result.publicState.gameNo++;
    perf.reads.result.finished = { ...long, gameNo: long.gameNo + 1 };
    await perf.page.getByRole("button", { name: "Present", exact: true }).waitFor();
    const jsTransfer = await bytes();
    const samples = [];
    for (let run = 0; run < 10; run++) {
      const direction = run % 2 ? "Result" : "Story";
      const duration = await perf.page.getByRole("tab", { name: direction, exact: true }).evaluate((tab) => new Promise((resolve) => {
        const start = performance.now();
        tab.click();
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - start)));
      }));
      samples.push(duration);
    }
    await perf.page.getByRole("tab", { name: "Story", exact: true }).click();
    assert.equal(await perf.page.locator("[data-epilogue-story] article").count(), 6);
    assert.equal(await perf.page.locator("[data-epilogue-story] img").count(), 0);
    await screenshot(perf.page, "after-story-30-nights");
    samples.sort((a, b) => a - b);
    console.log(JSON.stringify({ nights: 30, seats: 20, events: long.events.length, samples: samples.length,
      medianMs: Math.round((samples[4] + samples[5]) / 2), p95Ms: Math.round(samples[9]), jsTransferEncodedBytes: jsTransfer,
      jsAfterPublicationBytes: jsTransfer - lobbyJs }));
    await perf.page.close();
    console.log("PASS: 11 Epilogue fixtures, matrix, presentation, keyboard, fullscreen fallback, privacy and memory pin");
  }
} finally {
  await browser.close();
}
