import assert from "node:assert/strict";
import { chromium } from "playwright";
import { base, noOverflow } from "./helpers.mjs";

const browser = await chromium.launch({
  executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE,
});

async function verifyLayout(page, width) {
  assert.equal(await page.locator("h1").count(), 1);
  assert.ok(await noOverflow(page), `Overflow at ${width}px`);
}

try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(base);
    await verifyLayout(page, width);
    await page.getByRole("heading", { name: "WEREWOLF", exact: true }).waitFor();
    const play = page.getByRole("link", { name: "Chơi ngay", exact: true });
    assert.equal(await play.getAttribute("href"), "/play");
    const playBox = await play.boundingBox();
    assert.ok(playBox && playBox.width >= 44 && playBox.height >= 44);
    assert.equal(await page.locator(".home-hero-day").count(), 0, "day image is not requested before the toggle");
    for (const [name, href] of [["Tham gia phòng", "/play"], ["Tạo phòng", "/play#host"]]) {
      const link = page.getByRole("link", { name, exact: true });
      assert.equal(await link.getAttribute("href"), href);
      const box = await link.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44 && box.y + box.height <= 800, `${name} is within the first view and meets the touch size at ${width}px`);
    }
    assert.equal(await page.locator(".landing-sound audio").evaluate(audio => audio.paused && !audio.autoplay), true);
  }

  const sound = page.getByRole("button", { name: "Phát tiếng sói tru" });
  await sound.click();
  await page.waitForFunction(() => !document.querySelector(".landing-sound audio").paused);
  await sound.and(page.locator('[aria-pressed="true"]')).waitFor();

  for (const [label, path] of [["Thế giới", "/about"], ["Bộ bài", "/decks"], ["Nhân vật", "/features"], ["Hướng dẫn", "/how-to-play"], ["Ủng hộ", "/support"]]) {
    const link = page.getByRole("navigation", { name: "Điều hướng trang chủ" }).getByRole("link", { name: label, exact: true });
    await link.click();
    await page.waitForURL(new URL(path, base).href);
    assert.equal(await link.getAttribute("aria-current"), "page");
    await verifyLayout(page, 1280);
    assert.equal(await page.locator(".landing-sound audio").count(), 0);
  }

  await page.goto(base);
  const create = page.getByRole("link", { name: "Tạo phòng", exact: true });
  for (let tab = 0; tab < 20; tab++) {
    await page.keyboard.press("Tab");
    if (await create.evaluate(node => document.activeElement === node)) break;
  }
  assert.ok(await create.evaluate(node => document.activeElement === node), "The create-room link is reachable by tabbing");
  assert.equal(await create.evaluate(node => getComputedStyle(node).outlineStyle), "solid");
  await page.keyboard.press("Enter");
  const [created] = await Promise.all([
    page.waitForResponse((response) => new URL(response.url()).pathname === "/api/room" &&
      response.request().method() === "POST" && response.request().postDataJSON()?.action === "create"),
    page.getByRole("button", { name: "Tạo phòng", exact: true }).click(),
  ]);
  assert.equal(created.status(), 200, `Create-room HTTP status ${created.status()} (Retry-After: ${created.headers()["retry-after"] ?? "none"})`);
  assert.equal(typeof (await created.json()).recoveryCode, "string", "Successful create must issue a recovery code in this fixture");
  await page.getByRole("button", { name: "Tôi đã lưu mã", exact: true }).click(); // the one-time recovery code panel
  await page.waitForURL(/\/host\/[A-Z0-9]{4}$/);
  await page.getByRole("heading", { name: "Sảnh chờ", exact: true }).waitFor();
  const code = new URL(page.url()).pathname.split("/").at(-1);
  const hostHud = page.locator(".game-hud");
  assert.equal(await hostHud.locator(".game-hud-code").innerText(), code);
  await hostHud.getByRole("button", { name: "English", exact: true }).waitFor();
  await page.getByRole("img", { name: `QR vào phòng ${code}`, exact: true }).waitFor();
  const invitation = await page.getByRole("textbox", { name: "Link vào phòng" }).inputValue();
  assert.equal(new URL(invitation).pathname, `/p/${code}`);

  const guest = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await guest.goto(base);
  const menu = guest.locator(".landing-nav-toggle");
  const home = guest.getByRole("link", { name: "Ma Sói, trang chủ", exact: true }).first();
  await home.focus();
  await guest.keyboard.press("Tab");
  assert.equal(await menu.evaluate(node => node === document.activeElement), true);
  assert.equal(await menu.getAttribute("aria-expanded"), "false");
  await guest.keyboard.press("Enter");
  assert.equal(await menu.getAttribute("aria-expanded"), "true");
  await guest.keyboard.press("Tab");
  const overview = guest.getByRole("navigation", { name: "Điều hướng trang chủ" }).getByRole("link", { name: "Thế giới", exact: true });
  assert.equal(await overview.evaluate(node => node === document.activeElement), true);
  await guest.keyboard.press("Escape");
  assert.equal(await menu.getAttribute("aria-expanded"), "false");
  assert.equal(await menu.evaluate(node => node === document.activeElement), true);
  await menu.click();
  await guest.getByRole("button", { name: "English", exact: true }).click();
  const mobileNav = guest.getByRole("navigation", { name: "Homepage navigation" });
  const guide = mobileNav.getByRole("link", { name: "How to play", exact: true });
  await guide.click();
  await guest.waitForURL(new URL("/how-to-play", base).href);
  assert.equal(await menu.getAttribute("aria-expanded"), "false");
  await menu.click();
  assert.equal(await guide.getAttribute("aria-current"), "page");
  await mobileNav.getByRole("link", { name: "Play now", exact: true }).click();
  await guest.waitForURL(new URL("/play", base).href);
  assert.equal(await mobileNav.getByRole("link", { name: "Play now", exact: true }).getAttribute("aria-current"), "page");
  await guest.setViewportSize({ width: 360, height: 640 });
  const join = guest.getByRole("button", { name: "Join room", exact: true });
  await join.waitFor();
  await guest.evaluate(() => document.fonts.ready);
  const joinBox = await join.boundingBox();
  assert.ok(joinBox.y + joinBox.height <= 640, "Join button fits on a short phone before typing");
  await guest.setViewportSize({ width: 390, height: 800 });
  await guest.getByLabel("Display name").fill("Minh");
  await guest.getByLabel("Room code").fill("ABC");
  await guest.getByRole("button", { name: "Join room", exact: true }).click();
  await guest.getByRole("alert").filter({ hasText: "Enter the 4-character code" }).waitFor();
  assert.equal(await guest.getByLabel("Room code").inputValue(), "ABC");
  await guest.getByLabel("Room code").fill(code);
  await guest.getByRole("button", { name: "Join room", exact: true }).click();
  await guest.waitForURL(new URL(invitation).href);
  await guest.locator(".seat-grid button").first().click();
  await guest.getByRole("button", { name: "Leave seat", exact: true }).waitFor();
  const playerHud = guest.locator(".game-hud");
  assert.equal(await playerHud.locator(".game-hud-code").innerText(), code);
  assert.equal(await playerHud.locator(".game-hud-name").innerText(), "Minh");
  await playerHud.getByRole("button", { name: "Tiếng Việt", exact: true }).waitFor();
  await verifyLayout(guest, 390);
  await playerHud.getByRole("button", { name: "Exit to home", exact: true }).click();
  await guest.waitForURL(new URL("/", base).href);
  await menu.click();
  await mobileNav.getByRole("link", { name: "The World", exact: true }).waitFor();
  await mobileNav.getByRole("button", { name: "Tiếng Việt", exact: true }).waitFor();
  await guest.keyboard.press("Escape");
  await verifyLayout(guest, 390);

  await guest.goto(base + "/play#host");
  await guest.locator(".stepper").waitFor();
  await guest.goto(base + "/play#recover");
  await guest.locator(".recovery-entry[open] .recovery-form").waitFor();
  await guest.goBack();
  await guest.locator(".recovery-entry:not([open])").waitFor();

  await guest.goto(base + "/features");
  for (const link of await guest.locator(".site-footer nav a").all()) {
    const box = await link.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, "Footer touch target");
  }
  const search = guest.getByRole("searchbox", { name: "Search cards" });
  await search.fill("ban soi");
  assert.ok((await search.boundingBox()).height >= 44, "Card search has a full touch target");
  await guest.getByRole("heading", { name: "Half-Wolf", exact: true }).waitFor();
  assert.equal(await guest.locator(".role-library-card").count(), 1);
  await search.fill("no-match-000");
  await guest.getByRole("button", { name: "Clear filters" }).click();
  assert.ok(await search.evaluate(node => document.activeElement === node));
  await verifyLayout(guest, 390);
  console.log("PASS: mobile reflow, room entry, keyboard focus, reduced motion, quiet audio, bilingual controls and role search");
} finally {
  await browser.close();
}
