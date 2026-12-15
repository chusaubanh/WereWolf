import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { base, noOverflow, openPage } from "./helpers.mjs";

const output = process.env.WEREWOLF_REPLAY_SHOTS;
if (output) mkdirSync(output, { recursive: true });
const data = JSON.parse(readFileSync("Spec/fixtures/chronicle-v1-handoff.json", "utf8"));
const browser = await chromium.launch();
const capture = (page, label) => output ? page.screenshot({ path: `${output}/${label}.png`, fullPage: true }) : undefined;
const loadedScripts = (page) => page.evaluate(() => Object.fromEntries(performance.getEntriesByType("resource")
  .filter(({ name }) => name.includes("/_next/") && name.endsWith(".js"))
  .map(({ name, encodedBodySize }) => [name, encodedBodySize])));

async function mount(snapshot, width = 390, height = 844, locale = "en") {
  const page = await openPage(browser, { width, height }, { "masoi:name": "Viewer", "masoi:language": locale });
  const responses = { mutations: 0, reads: 0, view: {
    as: "player", status: "dealt", seatCount: snapshot.roster.length, gameNo: snapshot.gameNo,
    seats: {}, mySeat: 1, myName: "Viewer", finished: snapshot,
    publicState: { gameNo: snapshot.gameNo, publicRevision: snapshot.publicRevision, phase: { kind: "day", n: 1 },
      deadSeats: [], status: "finished", announcement: { kind: "win", winner: snapshot.winner.label } },
  } };
  await page.route("**/api/room*", async (route) => {
    if (route.request().method() !== "GET") {
      responses.mutations++;
      return route.abort();
    }
    responses.reads++;
    return route.fulfill({ json: responses.view });
  });
  await page.goto(`${base}/p/ABCD`);
  return { page, responses };
}
const replay = (page) => page.locator("[data-chronicle-replay]");
const seek = (section) => section.getByRole("slider", { name: "Seek to event" });
const hasSequence = async (section, sequence) =>
  assert.equal(await seek(section).inputValue(), String(sequence));
const open = (scope, label = "Replay") => scope.getByRole("tab", { name: label, exact: true }).click();

function extended(count) {
  const game = data.longNames;
  return { ...game, events: [game.events[0], ...Array.from({ length: count - 2 }, (_, i) => {
    const phase = Math.floor(i * 60 / (count - 2));
    const night = phase % 2 === 0;
    return {
      phase: { kind: night ? "night" : "day", n: 1 + Math.floor(phase / 2) },
      fact: night ? { kind: "morning", deaths: 0 } : { kind: "vote", seat: null, voteIndex: 1 },
    };
  }), game.events.at(-1)].map((event, index) => ({ ...event, sequence: index + 1, id: `${game.gameId}:${index + 1}` })) };
}

try {
  for (const [i, [key, snapshot]] of Object.entries(data).entries()) {
    const [width, height] = [[360,640], [390,844], [844,390], [1440,900], [1920,1080]][i % 5];
    const { page } = await mount(snapshot, width, height);
    if (key === "legacy") {
      await page.getByText("This older recap has no replay data.").waitFor();
      assert.equal(await page.getByRole("tab", { name: "Replay", exact: true }).count(), 0);
    } else {
      await open(page);
      const view = replay(page);
      await view.getByRole("heading", { name: "The Table of Truth" }).waitFor();
      await hasSequence(view, 1);
      assert.equal(await view.locator("[data-replay-seat]").count(), snapshot.roster.length);
      const slider = seek(view);
      await slider.focus();
      await page.keyboard.press("End");
      await hasSequence(view, snapshot.events.length);
      assert.equal(await view.getByRole("heading", { name: "Published results" }).count(), 1);
      await view.getByRole("button", { name: "Restart replay" }).click();
      await hasSequence(view, 1);
      if (key === "missing") {
        await view.getByRole("combobox", { name: "Playback speed" }).selectOption("2");
        await view.getByRole("button", { name: "Play", exact: true }).click();
        await view.getByRole("button", { name: "Restart replay" }).waitFor();
        await page.waitForTimeout(850);
        await hasSequence(view, snapshot.events.length);
      }
      await view.getByRole("button", { name: "List view" }).click();
      assert.equal(await view.locator("[data-layout=list]").count(), 1);
      if (key === "doubleFace") {
        await view.locator("[data-replay-seat='1']").click();
        assert.equal(await view.locator("figure img").count(), 2);
        assert.deepEqual(await view.locator("figure img").evaluateAll((images) =>
          images.map((image) => new URL(image.src).searchParams.get("url"))),
        snapshot.roster[0].hand.map((id) => `/roles/${id}.webp`));
      }
      if (key === "longNames") await page.addStyleTag({ content: "html { font-size: 200%; }" });
      assert.ok(await noOverflow(page), key);
    }
    await page.close();
  }
  for (const patch of [{ publication: "preview" }, { schemaVersion: 2 }]) {
    const { page } = await mount({ ...data.longNames, ...patch });
    await page.getByText("This game’s results couldn’t be read.").waitFor();
    assert.equal(await page.getByRole("tab", { name: "Replay", exact: true }).count(), 0);
    await page.close();
  }
  const literal = structuredClone(data.village);
  literal.roster[0].displayName = "<b>Literal</b>";
  const escaped = await mount(literal);
  await open(escaped.page);
  const safeSeat = replay(escaped.page).locator("[data-replay-seat='1']");
  assert.ok((await safeSeat.textContent()).includes("<b>Literal</b>"));
  assert.equal(await safeSeat.locator("b").count(), 0);
  await escaped.page.close();
  for (const count of [12, 13]) {
    const fixture = structuredClone(data.longNames);
    fixture.roster.length = count;
    fixture.stats.players = count;
    fixture.events[0].fact.players = count;
    fixture.winner.seats = fixture.winner.seats.filter((seat) => seat <= count);
    const { page } = await mount(fixture, 1366, 768);
    await open(page);
    await replay(page).locator(`[data-layout=${count === 12 ? "ring" : "grid"}]`).waitFor();
    await page.close();
  }

  const sample = await mount(data.identityChanges, 1440, 900);
  const { page, responses } = sample;
  await page.getByRole("tab", { name: "Story", exact: true }).click();
  const first = page.getByRole("button", { name: "Replay event", exact: true }).nth(1);
  const storySequence = Number((await first.getAttribute("id")).split(":").at(-1));
  await first.click();
  const view = replay(page);
  await view.waitFor();
  await hasSequence(view, storySequence);
  await view.getByRole("button", { name: "Back to the epilogue" }).click();
  assert.ok(await first.evaluate((el) => new Promise((resolve) =>
    requestAnimationFrame(() => resolve(el === document.activeElement)))));
  await page.getByRole("tab", { name: "Highlights", exact: true }).click();
  const highlight = page.getByRole("button", { name: "Replay event", exact: true }).first();
  const highlightSequence = Number((await highlight.getAttribute("id")).split(":").at(-1));
  await highlight.click();
  await hasSequence(view, highlightSequence);
  await capture(page, "personal-replay-1440");
  await view.getByRole("combobox", { name: "Playback speed" }).selectOption("2");
  await view.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForFunction((n) => Number(document.querySelector("[data-chronicle-replay] input[type=range]").value) > n, highlightSequence);
  await view.locator("[data-replay-seat]").first().click();
  const paused = await seek(view).inputValue();
  await page.waitForTimeout(900);
  await hasSequence(view, paused);
  await view.getByRole("button", { name: "Play", exact: true }).click();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(900);
  await hasSequence(view, paused);
  responses.view = { ...responses.view, status: "lobby", publicState: null, finished: undefined };
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.getByText("The room has moved on", { exact: false }).waitFor();
  await hasSequence(view, paused);
  await page.reload();
  await page.getByRole("heading", { name: "Waiting for the deal" }).waitFor();
  assert.equal(await replay(page).count(), 0);
  assert.equal(responses.mutations, 0);
  await page.close();

  const shared = await mount(data.longNames, 1920, 1080);
  await shared.page.getByRole("button", { name: "Present", exact: true }).click();
  const dialog = shared.page.getByRole("dialog", { name: "Present the epilogue" });
  await open(dialog);
  const sharedReplay = replay(dialog);
  await sharedReplay.waitFor();
  await sharedReplay.locator("[data-replay-seat='1']").click();
  for (const { displayName } of data.longNames.roster) assert.ok(!(await dialog.innerHTML()).includes(displayName));
  assert.equal(await dialog.getByRole("button", { name: "Play another game" }).count(), 0);
  await capture(shared.page, "shared-replay-1920");
  await dialog.getByRole("button", { name: "Show player names" }).click();
  assert.ok((await sharedReplay.textContent()).includes(data.longNames.roster[0].displayName));
  await dialog.getByRole("button", { name: "Hide player names" }).click();
  assert.ok(!(await sharedReplay.textContent()).includes(data.longNames.roster[0].displayName));
  await dialog.getByRole("button", { name: "Next event", exact: true }).click();
  await hasSequence(sharedReplay, 2);
  shared.responses.view = { ...shared.responses.view, status: "lobby", publicState: null, finished: undefined };
  await shared.page.getByText("The room has moved on", { exact: false }).waitFor({ state: "attached" });
  await hasSequence(sharedReplay, 2);
  await shared.page.evaluate(() => Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: false }));
  await dialog.getByRole("button", { name: "Fullscreen" }).click();
  await dialog.getByText("Fullscreen is unavailable.", { exact: false }).waitFor();
  await dialog.getByRole("button", { name: "Exit presentation" }).click();
  await dialog.waitFor({ state: "hidden" });
  await shared.page.close();

  const vi = await mount(data.doubleFace, 360, 640, "vi");
  await open(vi.page, "Phát lại");
  await vi.page.getByRole("heading", { name: "Bàn Chơi Sự Thật" }).waitFor();
  await capture(vi.page, "personal-replay-360-vi");
  await vi.page.close();

  for (const count of [62, 10_000]) {
    const { page, responses } = await mount(extended(count), 1440, 900);
    await page.getByRole("button", { name: "Present", exact: true }).waitFor();
    const before = await loadedScripts(page);
    await open(page);
    const section = replay(page);
    await section.waitFor();
    const samples = [];
    for (let i = 1; i <= 10; i++) {
      samples.push(await seek(section).evaluate((el, value) => new Promise((resolve) => {
        const start = performance.now();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, String(value));
        el.dispatchEvent(new Event("input", { bubbles: true }));
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(Math.round(performance.now() - start))));
      }), 1 + ((i * 997) % count)));
    }
    await hasSequence(section, 1 + ((10 * 997) % count));
    const after = await loadedScripts(page);
    const addedJs = Object.entries(after).filter(([url]) => !(url in before)).reduce((sum, [, size]) => sum + size, 0);
    console.log(JSON.stringify({ count, samples: samples.length, p95Ms: Math.max(...samples),
      jsBeforeBytes: Object.values(before).reduce((a, b) => a + b, 0), addedJs }));
    assert.equal(responses.mutations, 0);
    await page.close();
  }

  console.log("PASS: replay 11 fixtures, exact anchors, focus, transport, privacy, rematch, layout, VI/EN and stress");
} finally {
  await browser.close();
}
