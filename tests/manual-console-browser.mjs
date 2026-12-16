import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { base, noOverflow, openPage, prepareDeck } from "./helpers.mjs";

const output = process.env.WEREWOLF_CONSOLE_SCREENSHOTS;
if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });

async function call(token, body, code) {
  const res = await fetch(base + "/api/room" + (body ? "" : `?code=${code}&game=1`), {
    method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-token": token },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}
async function fixture(size, composition) {
  const { data: { code, hostToken } } = await call("", { action: "create", seatCount: size });
  const read = (token = hostToken) => call(token, undefined, code).then((res) => res.data);
  async function send(action, fields, status = 200, token = hostToken) {
    const res = await call(token, { action, code, ...fields });
    assert.equal(res.status, status, JSON.stringify(res.data));
    return res.data;
  }
  const guest = crypto.randomUUID();
  for (let seat = 1; seat <= size; seat++) {
    await send("seat", { seat, name: `Player ${seat}` }, 200, seat === 1 ? guest : crypto.randomUUID());
  }
  const { room } = await read();
  await send("deal", await prepareDeck(send, room, composition));
  return { code, hostToken, guest, read, send };
}
async function hostPage(game, width, en = true) {
  const page = await openPage(browser, { width, height: 960 }, { [`masoi:host:${game.code}`]: game.hostToken, "masoi:language": en ? "en" : "vi" });
  await page.goto(`${base}/host/${game.code}`);
  await page.locator(".gm-console").waitFor();
  return page;
}
async function snapshot(page, label) {
  assert.ok(await noOverflow(page), label);
  if (!output) return;
  await page.evaluate(async () => {
    window.scrollTo({ top: 0, behavior: "instant" });
    await document.fonts.ready;
    await Promise.all([...document.images].filter((img) => {
      const { top, bottom, height } = img.getBoundingClientRect();
      return height > 0 && bottom > 0 && top < innerHeight;
    }).map((img) => img.decode()));
  });
  await page.screenshot({ path: join(output, `${label}.png`), fullPage: page.viewportSize().width < 541 });
  if (process.env.WEREWOLF_CONSOLE_MATRIX && /^(01|03|05|07)-/.test(label)) {
    const original = page.viewportSize();
    for (const [width, height] of [[360,640], [390,844], [412,915], [768,1024], [1280,720], [1440,900], [844,390]]) {
      await page.setViewportSize({ width, height });
      const panel = page.locator(".manual-host-tabs [role=tabpanel]:visible").first();
      await panel.evaluate(el => window.scrollTo({top: el.getBoundingClientRect().top + scrollY - (document.querySelector(".game-hud")?.getBoundingClientRect().height || 140), behavior:"instant"}));
      assert.ok(await noOverflow(page), label + " " + width);
      await page.screenshot({ path: join(output, `${label}-${width}x${height}.png`), animations: "disabled" });
    }
    await page.setViewportSize(original);
  }
}

try {
  const game = await fixture(7, { wolf: 1, guard: 1, witch: 1, seer: 1, hunter: 1, lycan: 1, villager: 1 });
  const initial = await game.read();
  const seat = (role) => Number(Object.keys(initial.room.roles).find((id) => initial.room.roles[id] === role));
  const page = await hostPage(game, 1440);
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const open = async (id) => {
    const trigger = page.locator(`.gm-timeline [data-step="${id}"]`);
    await trigger.click();
    await trigger.and(page.locator('[aria-current="step"]')).waitFor();
  };
  const target = (n) => page.locator(`.gm-board [data-seat="${n}"]`);
  // Wait for the server to confirm the call: reading the draft revision before the write lands makes later commands stale.
  const finish = () => Promise.all([
    page.waitForResponse((res) => res.request().method() === "POST" && res.url().endsWith("/api/room") && res.request().postDataJSON()?.action === "manualConsole"),
    btn("Finish call").click(),
  ]);
  await open("wolfmeet");
  await finish();
  await open("seer");

  let lost = false;
  await page.route("**/api/room", async (route) => {
    const body = route.request().method() === "POST" ? route.request().postDataJSON() : null;
    if (!lost && body?.action === "manualConsole" && body.command.kind === "record") {
      lost = true;
      assert.equal((await route.fetch()).status(), 200);
      await route.abort("connectionreset");
    } else await route.continue();
  });
  await target(seat("lycan")).click();
  await page.getByText("Tell the player", { exact: true }).waitFor();
  assert.match(await page.locator(".gm-feedback").innerText(), /WEREWOLF/i);
  assert.equal(lost, true);
  const recorded = await game.read();
  assert.equal(recorded.manualDraft.revision, 4);
  assert.equal((await game.read(game.guest)).nightConsole, undefined);
  assert.equal((await game.read(game.guest)).manualDraft, undefined);
  await page.reload();
  await page.getByText("Tell the player", { exact: true }).waitFor();
  await snapshot(page, "01-seer-private-verdict-desktop");
  await finish();
  await open("guard");
  await target(seat("seer")).click();
  await finish();
  await open("wolf");
  await target(seat("lycan")).click();
  await finish();
  await open("witch");
  await page.getByRole("group", { name: "Choose ability" }).getByRole("button", { name: "Save potion", exact: true }).click();
  await page.locator('[data-confirm-ability="save"]').click();
  await target(seat("hunter")).click();
  await page.locator('[data-resource="poison"][data-state="reserved"]').waitFor({ timeout: 10_000 }).catch(async (error) => {
    const state = await game.read();
    console.error({ tonight: state.manualDraft?.tonight, resources: await page.locator(".gm-resources").innerText(), role: await page.locator(".gm-role").innerText() });
    throw error;
  });
  await snapshot(page, "02-witch-reserved-potions-desktop");
  await finish();

  const revision = (await game.read()).manualDraft.revision;
  const fields = { gameNo: 1, gameRevision: 0, draftRevision: revision, command: { instance: "1:night:1:wolf", kind: "open" } };
  await game.send("manualConsole", { ...fields, opId: "invalid-user" }, 403, game.guest);
  const winner = await Promise.all([
    game.send("manualConsole", { ...fields, opId: "same-action" }),
    game.send("manualConsole", { ...fields, opId: "same-action" }),
  ]);
  assert.equal(winner[0].draft.revision, winner[1].draft.revision);
  await game.send("manualConsole", { ...fields, opId: "same-action", command: { ...fields.command, kind: "decline" } }, 409);
  await game.send("manualConsole", { ...fields, opId: "stale-tab" }, 409);
  await page.reload();
  await page.locator(".gm-console").waitFor();
  await btn("Preview secret result").click();
  await btn("Confirm & publish morning").waitFor();
  await page.reload();
  await btn("Confirm & publish morning").waitFor();
  await snapshot(page, "03-night-private-public-review-desktop");
  const rejectPublish = (route) => route.request().method() === "POST" && route.request().postDataJSON()?.action === "manualPublishNight"
    ? route.fulfill({ status: 400, json: { error: "Test publish rejected" } }) : route.fallback();
  await page.route("**/api/room", rejectPublish);
  await btn("Confirm & publish morning").click();
  await page.getByText("Test publish rejected", { exact: true }).waitFor();
  await btn("Confirm & publish morning").waitFor();
  await page.unroute("**/api/room", rejectPublish);
  await btn("Confirm & publish morning").click();
  await page.locator("[data-pending-event]").waitFor();
  await snapshot(page, "04-hunter-interruption-desktop");
  await btn("Do not shoot").click();
  await btn("Preview result").click();
  await btn("Confirm & publish").click();
  await page.getByRole("group", { name: "Table decision" }).locator(`[data-seat="${seat("seer")}"]`).click();
  await snapshot(page, "05-day-vote-desktop");
  await btn("Preview result").click();
  await btn("Confirm & publish").click();
  await btn("Start night 2").click();
  await page.locator(".gm-console").waitFor();
  await open("seer");
  await page.locator(".gm-role").getByText("Fake wake", { exact: true }).waitFor();
  await snapshot(page, "06-fake-wake-desktop");
  await finish();
  await open("witch");
  await page.locator(".gm-role").getByText("Ability exhausted.", { exact: true }).waitFor();
  for (const potion of ["save", "poison"]) await page.locator(`[data-resource="${potion}"][data-state="used"]`).waitFor();
  assert.equal(await page.locator('[data-confirm-ability], .gm-board [role="group"][aria-label="Choose ability"]').count(), 0, "used potions are not offered");
  assert.equal(await page.locator(".gm-board .gm-target:not([disabled])").count(), 0, "no seat can be picked for a used potion");
  await snapshot(page, "08-witch-potion-used-desktop");
  await page.close();

  const large = await fixture(20, { wolf: 3, guard: 1, seer: 1, villager: 15 });
  const mobile = await hostPage(large, 360, false);
  assert.equal(await mobile.locator('.gm-timeline ol').isVisible(), false, "mobile call list starts collapsed");
  await mobile.getByRole("button", { name: "Mở lịch gọi", exact: true }).click();
  assert.equal(await mobile.locator('.gm-timeline ol').isVisible(), true, "mobile call list can be opened");
  await mobile.locator('[data-step="seer"]').click();
  await mobile.locator('.gm-board [data-seat="20"]').waitFor();
  await snapshot(mobile, "07-console-20-seats-mobile");
  for (const width of [390, 768, 1280, 1440]) {
    await mobile.setViewportSize({ width, height: 960 });
    assert.ok(await noOverflow(mobile), `Overflow at ${width}px`);
  }
  console.log("PASS console at 360/390/768/1280/1440, private Seer, lost response, idempotency, stale tab, Witch, fake wake, Hunter, day vote, 20 seats and VI/EN");
} finally {
  await browser.close();
}
