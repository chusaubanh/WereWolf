// SPEC-11 Phase B UI: create -> one-time code, recover on a second device, lost authority on the first, transfer with countdown.
// Four runs: VI/EN at 1280 and 360 wide. Screenshots go to screenshots/spec11/ (gitignored).
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { base, prepareDeck } from "./helpers.mjs";
import { translateEnglish } from "../lib/translate.ts";

const shots = join("screenshots", "spec11");
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });

async function call(token, body, code) {
  const res = await fetch(base + "/api/room" + (body ? "" : `?code=${code}&game=1`), {
    method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-token": token }, body: body && JSON.stringify(body),
  });
  const data = await res.json();
  assert.ok(res.ok, JSON.stringify(data));
  return data;
}

async function device(lang, viewport) {
  const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
  await context.addInitScript((language) => { if (!localStorage.getItem("masoi:language")) localStorage.setItem("masoi:language", language); }, lang);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return { context, page, errors };
}

async function run(lang, viewport, label) {
  const T = (text) => (lang === "en" ? translateEnglish(text) : text);
  const mobile = viewport.width < 600;
  const shot = async (page, name) => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label} ${name}: no horizontal overflow`);
    const size = viewport.width === 1280 ? "desktop" : viewport.width === 360 ? "mobile" : `w${viewport.width}`;
    await page.screenshot({ path: join(shots, `${name}-${lang}-${size}.png`), fullPage: mobile });
  };
  const hostToken = (page, code) => page.evaluate((key) => localStorage.getItem(key), `masoi:host:${code}`);

  // 1. device A creates a room: one-time recovery panel
  const A = await device(lang, viewport);
  await A.page.goto(`${base}/play#host`);
  await A.page.getByRole("button", { name: T("Tạo phòng"), exact: false }).first().click();
  const panel = A.page.locator(".recovery-panel");
  await panel.waitFor();
  const issuedText = await panel.locator(".recovery-code").innerText();
  assert.match(issuedText, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(await A.page.evaluate(() => document.activeElement?.id), "recovery-title", "focus moves to the panel");
  await panel.getByRole("button", { name: T("Sao chép mã") }).waitFor();
  assert.ok(!A.page.url().includes(issuedText.replaceAll("-", "")), "no code in the URL");
  await shot(A.page, "create-panel");
  await panel.getByRole("button", { name: T("Bỏ qua"), exact: true }).click();
  await panel.getByText(T("Nếu mất cả mã này lẫn thiết bị quản trò, phòng sẽ không thể lấy lại quyền quản trò.")).waitFor();
  assert.equal(await panel.getByRole("button", { name: T("Vẫn bỏ qua") }).count(), 1, "skipping needs a second, informed click");
  const room = (await A.page.locator(".recovery-panel p strong").innerText()).trim();
  const recoveryCode = issuedText.replaceAll("-", "");
  await panel.getByRole("button", { name: T("Tôi đã lưu mã") }).click();
  await A.page.waitForURL(`**/host/${room}`);
  const token = await hostToken(A.page, room);
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  const stored = await A.page.evaluate(() => JSON.stringify([localStorage, sessionStorage].map((area) => Object.entries(area))));
  assert.ok(!stored.includes(recoveryCode), "the recovery code is not kept in browser storage");

  // 2. play on: five seats, a deal, a recorded console call -> night draft
  const players = Array.from({ length: 5 }, () => randomUUID());
  for (const [i, player] of players.entries()) await call(player, { action: "seat", code: room, seat: i + 1, name: `Người ${i + 1}` });
  const send = (action, fields) => call(token, { action, code: room, ...fields });
  const lobby = await call(token, undefined, room);
  await send("deal", await prepareDeck(async (action, fields) => send(action, fields), lobby.room, { wolf: 1, seer: 1, guard: 1, villager: 2 }));
  const dealt = await call(token, undefined, room);
  const wolfStep = dealt.nightConsole.steps.find((step) => step.id === "wolf");
  const victim = Number(Object.keys(dealt.room.roles).find((seat) => dealt.room.roles[seat] === "villager"));
  await send("manualConsole", { gameNo: 1, gameRevision: 0, draftRevision: dealt.manualDraft.revision, opId: randomUUID(),
    command: { instance: wolfStep.instance, kind: "record", ability: "action", targets: [victim] } });
  const titles = dealt.nightConsole.steps.map((step) => T(step.title));
  await A.page.reload();
  await A.page.locator(".gm-console").waitFor();
  const draftHtml = (title) => A.page.locator(".gm-timeline ol").textContent().then((text) => text.includes(title));
  for (const title of titles) assert.ok(await draftHtml(title), `host A sees ${title}`);
  const draftBefore = await A.page.locator(".gm-console").innerText();

  // the host settings: recovery set, transfer starts, counts down, cancels
  const access = A.page.locator(".host-access");
  await access.locator("summary").click();
  await access.getByText(T("Đã có mã khôi phục")).waitFor();
  await shot(A.page, "host-settings");
  await access.getByRole("button", { name: T("Chuyển quyền quản trò"), exact: true }).click();
  await access.locator(".recovery-code").waitFor();
  assert.match(await access.getByRole("timer").innerText(), /\d:\d\d/);
  await shot(A.page, "host-transfer");
  await access.getByRole("button", { name: T("Hủy"), exact: true }).click();
  await access.getByRole("button", { name: T("Chuyển quyền quản trò"), exact: true }).waitFor();
  assert.equal(await access.locator(".recovery-code").count(), 0, "a cancelled code disappears");
  assert.equal((await call(token, undefined, room)).transfer, null);

  // 3. device B recovers with the recovery code, using only the keyboard after the page loads
  const B = await device(lang, viewport);
  await B.page.goto(`${base}/play`);
  await B.page.getByRole("tab", { name: T("Quản trò") }).click();
  const summary = B.page.locator(".recovery-entry > summary");
  await summary.focus();
  await B.page.keyboard.press("Enter");
  await B.page.locator("#recover-room").waitFor();
  await shot(B.page, "recovery-form");
  const tabTo = async (id) => {
    for (let i = 0; i < 12 && (await B.page.evaluate(() => document.activeElement?.id)) !== id; i++) await B.page.keyboard.press("Tab");
    assert.equal(await B.page.evaluate(() => document.activeElement?.id), id, `keyboard reaches #${id}`);
  };
  await tabTo("recover-room");
  await B.page.keyboard.type(room);
  await tabTo("recover-code");
  await B.page.keyboard.type(issuedText.toLowerCase());
  await shot(B.page, "recovery-form-filled");
  await B.page.keyboard.press("Enter");
  const claimed = B.page.locator(".recovery-panel");
  await claimed.waitFor();
  const newCode = (await claimed.locator(".recovery-code").innerText()).replaceAll("-", "");
  assert.notEqual(newCode, recoveryCode, "the recovery code is rotated by a claim");
  await shot(B.page, "recovery-claimed");
  await claimed.getByRole("button", { name: T("Tôi đã lưu mã") }).click();
  await B.page.waitForURL(`**/host/${room}`);
  await B.page.locator(".gm-console").waitFor();
  assert.equal(await B.page.locator(".gm-console").innerText(), draftBefore, "same phase and draft on the new device");
  const tokenB = await hostToken(B.page, room);
  assert.notEqual(tokenB, token);
  assert.ok(!(await B.page.evaluate(() => JSON.stringify([localStorage, sessionStorage].map((area) => Object.entries(area))))).includes(newCode));
  assert.equal(await B.page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("masoi:claim:")).length), 0, "pending claim cleared");

  // 4. device A learns it lost authority and keeps nothing private
  await A.page.getByText(T(`Máy này đã mất quyền quản trò của phòng ${room}.`)).waitFor({ timeout: 20_000 });
  const gone = await A.page.locator("body").innerText();
  assert.equal(await A.page.locator(".gm-console").count(), 0);
  for (const title of titles) assert.ok(!gone.includes(title), `no "${title}" left in the DOM`);
  assert.equal(await hostToken(A.page, room), null, "stored host token removed");
  assert.equal(await A.page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("masoi:game:")).length), 0);
  assert.equal(await A.page.locator("#recover-room").inputValue(), room, "recovery form is prefilled with the room");
  await shot(A.page, "lost-authority");
  assert.equal(A.errors.length + B.errors.length, 0, `page errors: ${[...A.errors, ...B.errors].join("; ")}`);

  // 5. transfer from B to a third device C, with the countdown
  const accessB = B.page.locator(".host-access");
  await accessB.locator("summary").click();
  await accessB.getByRole("button", { name: T("Chuyển quyền quản trò"), exact: true }).click();
  await accessB.locator(".recovery-code").waitFor();
  const transferCode = (await accessB.locator(".recovery-code").innerText()).replaceAll("-", "");
  const C = await device(lang, viewport);
  await C.page.goto(`${base}/play`);
  await C.page.getByRole("tab", { name: T("Quản trò") }).click();
  await C.page.locator(".recovery-entry > summary").click();
  await C.page.locator("#recover-room").fill(room);
  await C.page.getByLabel(T("Mã chuyển quyền"), { exact: true }).first().check();
  await C.page.locator("#recover-code").fill("ABCD-EFGH-JKMN");
  await C.page.getByRole("button", { name: T("Nhận quyền quản trò") }).click();
  await C.page.locator(".recovery-error, #recover-error").waitFor();
  assert.equal(await C.page.locator("#recover-error").innerText(), T("Mã không đúng hoặc đã hết hạn."));
  await C.page.locator("#recover-code").fill(transferCode);
  await C.page.getByRole("button", { name: T("Nhận quyền quản trò") }).click();
  await C.page.locator(".recovery-panel").waitFor();
  await C.page.getByRole("button", { name: T("Tôi đã lưu mã") }).click();
  await C.page.waitForURL(`**/host/${room}`);
  await C.page.locator(".gm-console").waitFor();
  await B.page.getByText(T(`Máy này đã mất quyền quản trò của phòng ${room}.`)).waitFor({ timeout: 20_000 });
  assert.equal(await B.page.locator(".gm-console").count(), 0);

  // 6. the player view and the invite carry no host credential
  const playerPage = await device(lang, viewport);
  await playerPage.page.goto(`${base}/p/${room}`);
  await playerPage.page.waitForLoadState("networkidle");
  assert.ok(!/recover|khôi phục|transfer|chuyển quyền/i.test(await playerPage.page.locator("body").innerText()), "nothing host-only on the player page");
  for (const { context } of [A, B, C, playerPage]) await context.close();
}


// REC-04 / REC-06 in the browser: a lost response is settled by probing, and blocked storage never sends before the new code is saved.
async function extras() {
  const fresh = await call("", { action: "create", seatCount: 5 });
  const asHost = async (token, code) => (await fetch(`${base}/api/room?code=${code}`, { headers: { "x-token": token } }).then((res) => res.json())).as;
  const type = async (page, code, secret) => {
    await page.goto(`${base}/play#recover`);
    await page.locator("#recover-room").fill(code);
    await page.locator("#recover-code").fill(secret);
  };

  // lost response: the server commits, the browser never hears back
  const lost = await device("vi", { width: 1280, height: 800 });
  let dropped = 0;
  await lost.page.route("**/api/room", async (route) => {
    if (route.request().method() === "POST" && route.request().postData()?.includes("recoverHost") && !dropped++) {
      await route.fetch();
      return route.abort("connectionreset");
    }
    return route.continue();
  });
  await type(lost.page, fresh.code, fresh.recoveryCode);
  await lost.page.getByRole("button", { name: "Nhận quyền quản trò" }).click();
  await lost.page.locator(".recovery-panel").waitFor();
  assert.equal(dropped, 1, "the first response really was dropped");
  const tokenAfter = await lost.page.evaluate((key) => localStorage.getItem(key), `masoi:host:${fresh.code}`);
  assert.equal(await asHost(tokenAfter, fresh.code), "host", "the probe found the committed claim");
  assert.equal(await asHost(fresh.hostToken, fresh.code), "player", "old token is dead");
  assert.equal(await lost.page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("masoi:claim:")).length), 0);
  await lost.context.close();

  // response lost BEFORE the commit: the request never reaches the server, the retry repeats the same claim
  const early = await call("", { action: "create", seatCount: 5 });
  const unsent = await device("vi", { width: 1280, height: 800 });
  const bodies = [];
  await unsent.page.route("**/api/room", (route) => {
    if (route.request().method() === "POST" && route.request().postData()?.includes("recoverHost")) {
      bodies.push(JSON.parse(route.request().postData()));
      if (bodies.length === 1) return route.abort("connectionreset");
    }
    return route.continue();
  });
  await type(unsent.page, early.code, early.recoveryCode);
  await unsent.page.getByRole("button", { name: "Nhận quyền quản trò" }).click();
  await unsent.page.locator(".recovery-panel").waitFor({ timeout: 20_000 });
  assert.equal(bodies.length, 2, "one dropped request, one retry");
  for (const field of ["opId", "nextHostToken", "nextRecoveryCode", "recoveryCode"]) assert.equal(bodies[1][field], bodies[0][field], `${field} repeated exactly`);
  const earlyToken = await unsent.page.evaluate((key) => localStorage.getItem(key), `masoi:host:${early.code}`);
  const earlyView = await fetch(`${base}/api/room?code=${early.code}`, { headers: { "x-token": earlyToken } }).then((res) => res.json());
  assert.equal(earlyView.as, "host");
  assert.equal(earlyView.hostEpoch, 1, "exactly one rotation");
  await unsent.context.close();

  // blocked storage: the new code must be acknowledged before any request is sent
  const second = await call("", { action: "create", seatCount: 5 });
  const blocked = await device("vi", { width: 360, height: 640 });
  await blocked.context.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException("blocked", "SecurityError"); };
  });
  let claims = 0;
  await blocked.page.route("**/api/room", (route) => {
    if (route.request().method() === "POST" && route.request().postData()?.includes("recoverHost")) claims++;
    return route.continue();
  });
  await type(blocked.page, second.code, second.recoveryCode);
  await blocked.page.getByRole("button", { name: "Nhận quyền quản trò" }).click();
  await blocked.page.getByText("Lưu mã khôi phục mới trước khi tiếp tục").waitFor();
  assert.equal(claims, 0, "nothing is sent before the user confirms the new code is saved");
  assert.equal(await asHost(second.hostToken, second.code), "host", "the old host is untouched so far");
  await blocked.page.screenshot({ path: join(shots, "storage-blocked-vi-mobile.png"), fullPage: true });
  await blocked.page.getByRole("button", { name: "Tôi đã lưu mã mới, gửi yêu cầu" }).click();
  await blocked.page.getByText("Đã nhận quyền quản trò").waitFor();
  assert.equal(claims, 1);
  await blocked.page.getByText("Trình duyệt đang chặn lưu quyền quản trò").waitFor();
  assert.equal(await asHost(second.hostToken, second.code), "player");
  await blocked.context.close();
}

try {
  for (const [lang, viewport, label] of [
    ["vi", { width: 1280, height: 800 }, "vi desktop"], ["en", { width: 360, height: 640 }, "en 360x640"],
    ["en", { width: 1280, height: 800 }, "en desktop"], ["vi", { width: 360, height: 640 }, "vi 360x640"],
    ["vi", { width: 390, height: 844 }, "vi 390x844"],
  ]) {
    await run(lang, viewport, label);
    console.log(`  ok ${label}`);
  }
  await extras();
  console.log("  ok lost response and blocked storage");
  console.log("PASS: create code panel, recovery on a second device, lost-authority screen, transfer, VI/EN, 360 and 1280 wide, keyboard path");
} finally {
  await browser.close();
}
