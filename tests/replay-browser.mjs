import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { base, noOverflow, openPage } from "./helpers.mjs";

const output = process.env.WEREWOLF_REPLAY_SHOTS;
if (output) mkdirSync(output, { recursive: true });
const data = JSON.parse(readFileSync("Spec/fixtures/chronicle-v1-handoff.json", "utf8"));
const browser = await chromium.launch();
const visualBaseline = process.argv.includes("--visual-baseline");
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
      if (!visualBaseline && key === "duskAndSubstitution") {
        const badge = view.getByRole("complementary").locator("[data-kind]");
        for (const [sequence, kind] of [[1, "record"], [3, "target"], [7, "outcome"], [8, "transition"]]) {
          await slider.fill(String(sequence));
          const marker = badge.locator(`svg[aria-hidden="true"]`);
          assert.equal(await badge.getAttribute("data-kind"), kind);
          assert.equal(await marker.count(), 1);
        }
      }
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
    const board = replay(page).locator(`[data-layout=${count === 12 ? "ring" : "grid"}]`);
    await board.waitFor();
    if (!visualBaseline && count === 12) {
      const overlaps = await board.locator("button").evaluateAll((buttons) => {
        const rects = buttons.map((button) => button.getBoundingClientRect());
        return rects.flatMap((a, i) => rects.slice(i + 1).flatMap((b, j) =>
          a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom ? [[i + 1, i + j + 2, a.toJSON(), b.toJSON()]] : []));
      });
      assert.deepEqual(overlaps, [], "12-seat circular table separates touch targets");
    }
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
  if (!visualBaseline) {
    const board = view.locator("[data-layout=ring]");
    assert.equal(await board.locator("img").count(), 7);
    assert.ok(await board.locator('[data-kind="transition"]').count() > 0);
    const changed = data.identityChanges.events[highlightSequence - 1].fact;
    assert.equal(changed.kind, "identityChange");
    const changedSeat = board.locator(`[data-replay-seat="${changed.seat}"]`);
    assert.match(await changedSeat.innerText(), /Recorded role:/);
    assert.doesNotMatch(await changedSeat.innerText(), /Final role:/);
    const assignedArt = await changedSeat.locator("img").getAttribute("src");
    await changedSeat.focus();
    await page.keyboard.press("End");
    await hasSequence(view, data.identityChanges.events.length);
    assert.match(await changedSeat.innerText(), /Final role:/);
    assert.equal(await changedSeat.locator("img").getAttribute("src"), assignedArt);
    await page.keyboard.press("Home");
    await hasSequence(view, 1);
    await page.getByRole("tab", { name: "Replay", exact: true }).focus();
    await page.keyboard.press("ArrowLeft");
    await page.getByRole("tab", { name: "Highlights", exact: true, selected: true }).waitFor();
    await highlight.click();
    await hasSequence(view, highlightSequence);
  }
  await capture(page, "personal-replay-1440");
  await view.getByRole("combobox", { name: "Playback speed" }).selectOption("2");
  if (!visualBaseline) {
    await view.getByRole("button", { name: "Play", exact: true }).click();
    await view.getByRole("button", { name: "Pause", exact: true }).click();
    const stoppedAt = await seek(view).inputValue();
    await page.waitForTimeout(850);
    await hasSequence(view, stoppedAt);
    await seek(view).fill(String(highlightSequence));
  }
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
  if (!visualBaseline) {
    const controls = await sharedReplay.getByRole("group", { name: "Replay controls" }).boundingBox();
    const screen = await dialog.boundingBox();
    assert.ok(controls.y + controls.height <= screen.y + screen.height, "20-seat Shared transport fits the visible dialog");
  }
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

  if (!visualBaseline) {
    const { page } = await mount(data.doubleFace, 1920, 1080);
    await page.getByRole("button", { name: "Present", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Present the epilogue" });
    await open(dialog);
    const circular = replay(dialog).locator("[data-layout=ring]");
    await circular.waitFor();
    assert.equal(await circular.locator("[data-replay-seat]").count(), 7);
    assert.equal(await circular.locator("[data-replay-seat='1'] img").count(), 2);
    assert.ok(!(await circular.innerText()).includes(data.doubleFace.roster[0].displayName));
    const controls = await replay(dialog).getByRole("group", { name: "Replay controls" }).boundingBox();
    const screen = await dialog.boundingBox();
    assert.ok(controls.y + controls.height <= screen.y + screen.height, "7-seat Shared transport fits the visible dialog");
    await capture(page, "shared-circular-1920");
    await page.close();
    for (const [width, height, snapshot] of [[1366, 768, data.doubleFace], [1280, 720, data.longNames]]) {
      const { page } = await mount(snapshot, width, height);
      await page.getByRole("button", { name: "Present", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Present the epilogue" });
      await open(dialog);
      const view = replay(dialog);
      const next = view.getByRole("button", { name: "Next event", exact: true });
      await next.waitFor();
      const controls = await view.getByRole("group", { name: "Replay controls" }).boundingBox();
      const screen = await dialog.boundingBox();
      assert.ok(controls.y + controls.height <= screen.y + screen.height, `Shared transport fits ${width}×${height}`);
      await next.click();
      await hasSequence(view, 2);
      await capture(page, `shared-replay-${width}`);
      await page.close();
    }
  }

  const vi = await mount(data.doubleFace, 360, 640, "vi");
  await open(vi.page, "Phát lại");
  await vi.page.getByRole("heading", { name: "Bàn Chơi Sự Thật" }).waitFor();
  await capture(vi.page, "personal-replay-360-vi");
  await vi.page.close();

  for (const [width, height, motion] of [[360,640,"reduce"], [390,844,"no-preference"]]) {
    const { page } = await mount(data.lifeCycle, width, height);
    await page.emulateMedia({ reducedMotion: motion });
    await open(page);
    const view = replay(page);
    const revive = data.lifeCycle.events.find((event) => event.fact.kind === "revive");
    await seek(view).fill(String(revive.sequence));
    if (!visualBaseline) {
      const active = view.locator(`[data-replay-seat='${revive.fact.seat}']`);
      const marker = active.locator('[data-life-event="revive"]');
      assert.equal(await marker.count(), 1);
      assert.equal(await marker.evaluate((el) => getComputedStyle(el).animationName === "none"), motion === "reduce");
      const pane = view.getByRole("region", { name: "Table and event details" });
      const transport = view.getByRole("group", { name: "Replay controls" });
      await pane.evaluate(el => el.parentElement.scrollIntoView({ block: "start", behavior: "instant" }));
      const hud = await page.locator(".game-hud").boundingBox();
      const controls = await transport.boundingBox();
      assert.ok(await transport.locator("select").evaluateAll(items =>
        items.every(el => parseFloat(getComputedStyle(el).fontSize) >= 16)), "Readable chapter and speed controls");
      assert.ok((await pane.boundingBox()).y >= hud.y + hud.height - 1, "Replay table clears the sticky HUD");
      assert.ok(controls.y + controls.height <= height + 1, "Replay controls fit below the table");
      assert.ok((await pane.boundingBox()).y + (await pane.boundingBox()).height <= (await transport.boundingBox()).y);
      for (const control of await transport.locator("button, input, select").all()) {
        const { width, height } = await control.boundingBox();
        assert.ok(width >= 44 && height >= 44, `touch target ${width}×${height}`);
      }
      await seek(view).fill(String(revive.sequence - 1));
      assert.equal(await view.locator('[data-life-event="revive"]').count(), 0);
      assert.equal(await active.locator('[data-life-event="death"]').count(), 1);
      await seek(view).fill(String(revive.sequence));
      assert.ok(await noOverflow(page));
    }
    await capture(page, `personal-life-${width}`);
    await page.close();
  }

  for (const count of [62, 10_000]) {
    const { page, responses } = await mount(extended(count), 1440, 900);
    await page.getByRole("button", { name: "Present", exact: true }).waitFor();
    const before = await loadedScripts(page);
    await open(page);
    const section = replay(page);
    await section.waitFor();
    const firstArt = section.locator("[data-replay-seat] img").first();
    if (await firstArt.count()) await firstArt.evaluate((img) => img.decode());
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
    const artwork = await page.evaluate(() => performance.getEntriesByType("resource").filter((entry) => {
      const url = new URL(entry.name);
      return url.pathname === "/_next/image" && (url.searchParams.get("url") ?? "").startsWith("/roles/");
    }).map(({ encodedBodySize }) => encodedBodySize));
    console.log(JSON.stringify({ count, samples: samples.length, p95Ms: Math.max(...samples),
      jsBeforeBytes: Object.values(before).reduce((a, b) => a + b, 0), addedJs,
      artworkRequests: artwork.length, artworkBytes: artwork.reduce((a, b) => a + b, 0) }));
    assert.equal(responses.mutations, 0);
    await page.close();
  }

  console.log("PASS: replay 11 fixtures, exact anchors, focus, transport, privacy, rematch, layout, VI/EN and stress");
} finally {
  await browser.close();
}
