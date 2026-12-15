import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { base, noOverflow, openPage, prepareDeck } from "./helpers.mjs";
import { generateCode } from "../lib/recovery-code.ts";

const output = process.env.WEREWOLF_SPEC12_SCREENSHOTS;
if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });

async function request(token, body, code) {
  const response = await fetch(base + "/api/room" + (body ? "" : `?code=${code}&game=1`), {
    method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-token": token },
    body: body && JSON.stringify(body),
  });
  const data = await response.json();
  return { status: response.status, data };
}
async function fixture(size, composition, name = (seat) => `Player ${seat}`) {
  const created = await request("", { action: "create", seatCount: size });
  assert.equal(created.status, 200, JSON.stringify(created.data));
  const { code, hostToken } = created.data;
  const send = async (action, fields = {}, token = hostToken) => {
    const result = await request(token, { action, code, ...fields });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    return result.data;
  };
  const read = (token = hostToken) => request(token, undefined, code).then((result) => result.data);
  for (let seat = 1; seat <= size; seat++) await send("seat", { seat, name: name(seat) }, randomUUID());
  await send("deal", await prepareDeck(send, (await read()).room, composition));
  return { code, hostToken, send, read };
}
async function hostPage(room, viewport = { width: 360, height: 640 }, language = "vi", token = room.hostToken) {
  const page = await openPage(browser, viewport, { [`masoi:host:${room.code}`]: token, "masoi:language": language });
  await page.goto(`${base}/host/${room.code}`);
  await page.locator(".gm-console").waitFor();
  return page;
}
async function openStep(page, id) {
  const trigger = page.locator(`.gm-timeline [data-step="${id}"]`);
  if (!(await trigger.isVisible())) await page.getByRole("button", { name: "Mở lịch gọi" }).click();
  await trigger.click();
  await trigger.and(page.locator('[aria-current="step"]')).waitFor({ state: "attached" });
}
const bounds = (page) => page.evaluate(() => {
  const hud = document.querySelector(".game-hud").getBoundingClientRect();
  const role = document.querySelector(".gm-role-banner").getBoundingClientRect();
  const dock = document.querySelector(".gm-action-dock").getBoundingClientRect();
  const seats = [...document.querySelectorAll(".gm-board .gm-target")].map((el) => el.getBoundingClientRect());
  return { hudBottom: hud.bottom, roleTop: role.top, dockHeight: dock.height,
    minWidth: Math.min(...seats.map((rect) => rect.width)), minHeight: Math.min(...seats.map((rect) => rect.height)),
    columns: new Set(seats.slice(0, Math.min(4, seats.length)).map((rect) => rect.x)).size };
});
const checkLayout = async (page, label, dense = false) => {
  await page.locator(".gm-console").evaluate((el) => el.scrollIntoView({ block: "start" }));
  const box = await bounds(page);
  assert.ok(box.roleTop >= box.hudBottom - 1, `${label}: HUD covers role ${JSON.stringify(box)}`);
  assert.ok(box.minWidth >= 44 && box.minHeight >= 44, `${label}: seat under 44px ${JSON.stringify(box)}`);
  assert.ok(await noOverflow(page), `${label}: horizontal overflow`);
  if (dense) {
    assert.equal(box.columns, 4, `${label}: compact board columns`);
    assert.ok(box.dockHeight <= 110, `${label}: action dock too tall ${JSON.stringify(box)}`);
  }
  return box;
};

try {
  for (const size of [3, 7, 9, 15, 20]) {
    const wolves = Math.ceil(size / 5);
    const room = await fixture(size, { wolf: wolves, seer: 1, villager: size - wolves - 1 });
    const page = await hostPage(room);
    await openStep(page, "seer");
    const box = await checkLayout(page, `${size} seats`, size >= 15);
    assert.equal(await page.locator(".gm-board .gm-target").count(), size);
    assert.match(await page.locator('.gm-board [data-seat="1"]').getAttribute("aria-label"), /Ghế 1 · Player 1 · Còn sống/);
    assert.ok(await page.locator(".gm-action-context").getByText("Tiên tri").isVisible());
    if (output) await page.screenshot({ path: join(output, `${size}-seats-360.png`), animations: "disabled" });
    if (size === 20) {
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
      await checkLayout(page, "20 seats at 200% root font");
      await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
      for (const [width, height] of [[390, 844], [412, 915], [768, 1024], [1280, 720], [1440, 900], [844, 390]]) {
        await page.setViewportSize({ width, height });
        await checkLayout(page, `${width}x${height}`);
      }
      await page.setViewportSize({ width: 360, height: 390 }); // visual viewport shortened by a phone keyboard
      await checkLayout(page, "short visual viewport");
      assert.ok(box.minWidth >= 44 && box.minHeight >= 44);
    }
    await page.close();
  }

  const variable = await fixture(7, { wolf: 1, piper: 1, seer: 1, villager: 4 });
  const variablePage = await hostPage(variable);
  await openStep(variablePage, "piper");
  const charm = (await variable.read()).nightConsole.steps.find((step) => step.id === "piper");
  const [firstTarget, secondTarget] = charm.abilities[0].targets.filter((target) => !target.reason).map((target) => target.seat);
  assert.ok(firstTarget && secondTarget, "variable ability has two valid seats");
  await variablePage.locator(`.gm-board [data-seat="${firstTarget}"]`).click();
  await variablePage.getByRole("button", { name: "Ghi nhận các ghế đã chọn" }).click();
  await variablePage.locator(".gm-feedback[aria-live='polite']").waitFor();
  assert.deepEqual((await variable.read()).nightConsole.steps.find((step) => step.id === "piper").feedback.targets, [firstTarget]);
  await variablePage.getByRole("button", { name: "Hủy quyết định" }).click();
  const secondRecord = variablePage.waitForResponse((res) => res.request().method() === "POST" &&
    res.request().postDataJSON()?.action === "manualConsole" && res.request().postDataJSON()?.command?.kind === "record");
  await variablePage.locator(`.gm-board [data-seat="${secondTarget}"]`).click();
  await variablePage.locator(`.gm-board [data-seat="${firstTarget}"]`).click();
  assert.equal((await secondRecord).status(), 200);
  assert.deepEqual((await variable.read()).nightConsole.steps.find((step) => step.id === "piper").feedback.targets,
    [secondTarget, firstTarget], "second target auto-records in chosen order");
  await variablePage.close();

  const choices = await fixture(7, { alphawolf: 1, wolf: 1, seer: 1, villager: 4 });
  const choicePage = await hostPage(choices);
  await openStep(choicePage, "wolf");
  const abilityGroup = choicePage.getByRole("group", { name: "Chọn kỹ năng" });
  await abilityGroup.getByRole("button", { name: "Dùng lời nguyền" }).click();
  assert.equal(await abilityGroup.getByRole("button", { name: "Dùng lời nguyền" }).getAttribute("aria-pressed"), "true");
  await abilityGroup.getByRole("button", { name: "Sói cắn" }).click();
  assert.equal(await abilityGroup.getByRole("button", { name: "Sói cắn" }).getAttribute("aria-pressed"), "true");
  assert.equal(await choicePage.locator('.gm-board .gm-target[aria-pressed="true"]').count(), 0, "ability switch leaves no target selected");
  await choicePage.close();

  const room = await fixture(7, { wolf: 1, cupid: 1, seer: 1, witch: 1, villager: 3 },
    (seat) => seat <= 2 ? "An" : seat === 3 ? "Người chơi tên dài nhất" : `Player ${seat}`);
  const first = await hostPage(room);
  const second = await hostPage(room);
  const openCupid = async (page) => {
    await openStep(page, "cupid");
    await page.locator('.gm-role-banner h2').getByText("Thần tình yêu").waitFor();
  };
  await openCupid(first);
  await openCupid(second);
  const seat = (page, n) => page.locator(`.gm-board [data-seat="${n}"]`);
  await seat(first, 1).click();
  assert.equal(await seat(first, 1).getAttribute("aria-pressed"), "true");
  await seat(first, 1).click();
  assert.equal(await seat(first, 1).getAttribute("aria-pressed"), "false", "double tap toggles a local pick");
  await seat(first, 1).click();
  await seat(second, 2).click();
  assert.equal(await seat(first, 1).getAttribute("aria-pressed"), "true", "picks stay local to one tab");
  assert.equal(await seat(second, 2).getAttribute("aria-pressed"), "true");
  await first.setViewportSize({ width: 640, height: 360 });
  assert.equal(await seat(first, 1).getAttribute("aria-pressed"), "true", "rotation retains local pick");
  await first.setViewportSize({ width: 360, height: 640 });
  await first.reload();
  await seat(first, 1).waitFor();
  assert.equal(await seat(first, 1).getAttribute("aria-pressed"), "false", "reload drops unsaved local pick");
  assert.equal((await room.read()).nightConsole.steps.find((step) => step.id === "cupid").feedback, null);

  const transfer = await room.send("createHostTransfer", { opId: randomUUID() });
  const nextHostToken = randomBytes(32).toString("base64url");
  const claimed = await request(randomUUID(), { action: "claimHostTransfer", code: room.code, transferCode: transfer.transferCode,
    nextHostToken, nextRecoveryCode: generateCode(), opId: randomUUID() });
  assert.equal(claimed.status, 200, JSON.stringify(claimed.data));
  assert.equal((await room.read()).nightConsole, undefined, "old host cannot read private console");
  await second.locator(".gm-console").waitFor({ state: "detached", timeout: 15_000 });
  const current = await hostPage(room, { width: 360, height: 640 }, "vi", nextHostToken);
  await openCupid(current);
  assert.equal(await seat(current, 2).getAttribute("aria-pressed"), "false", "new host has no old local pick");
  const response = current.waitForResponse((res) => res.request().method() === "POST" && res.request().postDataJSON()?.action === "manualConsole"
    && res.request().postDataJSON()?.command?.kind === "record");
  await seat(current, 3).click();
  await seat(current, 2).click();
  assert.equal((await response).status(), 200);
  const saved = await request(nextHostToken, undefined, room.code);
  assert.deepEqual(saved.data.nightConsole.steps.find((step) => step.id === "cupid").feedback.targets, [3, 2], "ordered targets saved once");
  assert.match(await seat(current, 3).getAttribute("aria-label"), /Người chơi tên dài nhất/);
  assert.match(await seat(current, 1).getAttribute("aria-label"), /Ghế 1 · An/);
  assert.match(await seat(current, 2).getAttribute("aria-label"), /Ghế 2 · An/);
  const motion = await current.evaluate(() => getComputedStyle(document.querySelector(".gm-target")).transitionDuration);
  assert.equal(motion, "0s", "reduced motion removes seat transitions");
  assert.equal(await current.locator(".gm-feedback[aria-live='polite']").count(), 1, "feedback announced by live region");
  await openStep(current, "seer");
  const seer = (await request(nextHostToken, undefined, room.code)).data.nightConsole.steps.find((step) => step.id === "seer");
  const [focusSeat, nextSeat] = seer.abilities[0].targets.filter((target) => !target.reason).map((target) => target.seat);
  await seat(current, focusSeat).focus();
  assert.equal(await current.evaluate(() => document.activeElement?.getAttribute("data-seat")), String(focusSeat), "seat is keyboard focusable");
  await current.keyboard.press("Tab");
  assert.equal(await current.evaluate(() => document.activeElement?.getAttribute("data-seat")), String(nextSeat), "keyboard follows seat order");
  await current.keyboard.press("Shift+Tab");
  assert.equal(await current.evaluate(() => document.activeElement?.getAttribute("data-seat")), String(focusSeat));
  const cdp = await current.context().newCDPSession(current);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  assert.ok(nodes.some((node) => !node.ignored && node.role?.value === "button" &&
    node.name?.value?.includes(`Ghế ${focusSeat} ·`)), "target is named in accessibility tree");
  await current.keyboard.press("Enter");
  await current.getByText("Báo cho người chơi", { exact: true }).waitFor();
  await first.close(); await second.close(); await current.close();
  console.log("PASS SPEC-12: 3/7/9/15/20 seats, HUD/dock/44px, 200% text, viewport matrix, multi-pick, rotation, reload, tab isolation, transfer, ordered save, VI and reduced motion");
} finally {
  await browser.close();
}
