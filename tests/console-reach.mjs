import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { api, base, openPage, prepareDeck, noOverflow } from "./helpers.mjs";

// Re-run on each revision using the same browser, seat and viewport.
assert.equal(new URL(base).hostname, "127.0.0.1");
const folder = process.argv[2];
const expanded = process.argv.includes("--expanded");
const narrow = process.argv.includes("--narrow");
const baseline = process.argv.includes("--baseline");
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });
try {
  for (const size of process.argv.includes("--perf") ? Array(5).fill(7) : process.argv.includes("--all-sizes") ? [3, 7, 9, 15, 20] : [7, 15, 20]) {
    const { code, hostToken } = await api("", { action: "create", seatCount: size });
    const send = (action, fields) => api(hostToken, { action, code, ...fields });
    for (let seat = 1; seat <= size; seat++)
      await api(crypto.randomUUID(), { action: "seat", code, seat, name: "An" });
    const read = () => api(hostToken, undefined, code);
    const wolves = Math.ceil(size / 5);
    await send("deal", await prepareDeck(send, (await read()).room, { wolf: wolves, seer: 1, villager: size - wolves - 1 }));
    const game = await read();
    const step = game.nightConsole.steps.find(s => s.id === "seer");
    await send("manualConsole", { gameNo: 1, gameRevision: game.gameRevision, draftRevision: game.manualDraft.revision,
      opId: crypto.randomUUID(), command: { instance: step.instance, kind: "open" } });
    const page = await openPage(browser, narrow ? { width: 360, height: 640 } : { width: 390, height: 844 }, { [`masoi:host:${code}`]: hostToken });
    await page.goto(base + "/host/" + code);
    const target = page.locator(".gm-board [data-seat]:enabled").last();
    await target.waitFor();
    if (expanded) await page.getByRole("button", { name: "Mở lịch gọi" }).click();
    await page.locator(".gm-console").evaluate(el => el.scrollIntoView({ block: "start" }));
    const layout = await page.evaluate(() => {
      const hud = document.querySelector(".game-hud").getBoundingClientRect();
      const role = document.querySelector(".gm-role-banner").getBoundingClientRect();
      const dock = document.querySelector(".gm-action-dock").getBoundingClientRect();
      const targets = [...document.querySelectorAll(".gm-board .gm-target")].map((button) => button.getBoundingClientRect());
      return { hudBottom: hud.bottom, roleTop: role.top, dockHeight: dock.height,
        minWidth: Math.min(...targets.map((box) => box.width)), minHeight: Math.min(...targets.map((box) => box.height)),
        columns: new Set(targets.slice(0, Math.min(4, targets.length)).map((box) => box.x)).size };
    });
    if (!baseline) assert.ok(layout.roleTop >= layout.hudBottom - 1, `HUD covers role at ${size} seats: ${JSON.stringify(layout)}`);
    assert.ok(layout.minWidth >= 44 && layout.minHeight >= 44, `small seat target: ${JSON.stringify(layout)}`);
    if (!baseline) assert.ok(await page.locator(".gm-action-dock").getByText(step.title).isVisible(), "current role remains in dock");
    if (!baseline && narrow && size >= 15) assert.equal(layout.columns, 4, "dense board has four columns at 360px");
    const start = await page.evaluate(() => scrollY);
    await page.screenshot({ path: folder + "/" + size + "-seats-" + page.viewportSize().width + ".png", animations: "disabled" });
    assert.ok(await noOverflow(page));
    let mutations = 0;
    const latency = [];
    const writes = res => res.request().method() === "POST" && res.request().postDataJSON()?.action === "manualConsole";
    page.on("response", res => {
      if (writes(res)) { mutations++; latency.push(res.request().timing().responseStart); }
    });
    const firstResponse = page.waitForResponse(writes).then(() => performance.now());
    await target.click();
    await page.getByText("Báo cho người chơi", { exact: true }).waitFor();
    const feedbackMs = Math.round(performance.now() - await firstResponse);
    const recorded = await page.evaluate(() => scrollY);
    await Promise.all([page.waitForResponse(writes), page.getByRole("button", { name: "Hoàn tất lượt" }).click()]);
    const end = await page.evaluate(() => scrollY);
    const jsBytes = await page.evaluate(() => performance.getEntriesByType("resource").filter(e => e.name.includes(".js") && e.initiatorType === "script").reduce((n,e) => n+e.transferSize,0));
    console.log(JSON.stringify({ size, taps: 2, mutations, feedbackMs, recordMs: Math.round(latency[0]), jsBytes, scrollTravelPx: Math.abs(recorded-start) + Math.abs(end-recorded), layout }));
    await page.close();
  }
} finally { await browser.close(); }
