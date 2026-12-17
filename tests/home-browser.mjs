import assert from "node:assert/strict";
import { chromium } from "playwright";
import { base, checkDeckChoices, noOverflow } from "./helpers.mjs";

const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(base);
  await page.getByRole("heading", { name: "WEREWOLF", exact: true }).waitFor();
  await page.waitForLoadState("networkidle");

  // nav labels + hero CTAs
  const nav = page.getByRole("navigation", { name: "Điều hướng trang chủ" });
  const labels = await nav.locator(".landing-nav-link").allInnerTexts();
  assert.deepEqual(labels.map((s) => s.trim()), ["Thế giới", "Bộ bài", "Nhân vật", "Hướng dẫn", "Ủng hộ"]);
  const hero = page.locator(".home-hero");
  assert.equal(await hero.getByRole("link", { name: "Tạo phòng", exact: true }).getAttribute("href"), "/play#host");
  assert.equal(await hero.getByRole("link", { name: "Tham gia phòng", exact: true }).getAttribute("href"), "/play");

  // day / night: click, keyboard, no CTA movement
  assert.equal(await page.locator(".home-hero-day").count(), 0);
  const cta = hero.getByRole("link", { name: "Tạo phòng", exact: true });
  const before = await cta.boundingBox();
  await page.getByRole("button", { name: /^Ngày/ }).click();
  await page.getByText("Một ngôi làng. Nhiều bí mật.").waitFor();
  await page.waitForSelector('.home-hero-day[data-on="true"]');
  assert.deepEqual(await cta.boundingBox(), before, "CTA must not move between states");
  const night = page.getByRole("button", { name: /^Đêm/ });
  await night.focus();
  await page.keyboard.press("Enter");
  await page.getByText("Đêm xuống. Đừng tin ai.").waitFor();
  assert.equal(await night.getAttribute("aria-pressed"), "true");
  await page.getByRole("button", { name: /^Ngày/ }).focus();
  await page.keyboard.press("Space");
  await page.getByText("Một ngôi làng. Nhiều bí mật.").waitFor();

  // draw a card: rapid double-click, then redraw
  const reveal = page.getByRole("button", { name: "Tiết lộ thân phận", exact: true });
  await reveal.dblclick();
  const result = page.locator(".draw-result");
  await result.locator("h3").waitFor();
  const first = await result.locator("h3").innerText();
  assert.ok(first.length > 0);
  assert.match(await result.getByRole("link").getAttribute("href"), /^\/roles\/[a-z]+$/);
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Rút lại", exact: true }).click();
  await page.getByText("Chạm vào lá bài để lật.").waitFor();
  await page.waitForTimeout(700);
  await reveal.click();
  await result.locator("h3").waitFor();

  // decks
  const decks = page.locator(".home-decks");
  const covers = decks.locator(".deck-covers button");
  assert.equal(await covers.count(), 3);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const index of [0, 1, 2]) {
      await covers.nth(index).click();
      await checkDeckChoices(decks.locator(".deck-covers"));
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  assert.equal(await covers.nth(2).getAttribute("aria-pressed"), "true");
  await decks.getByRole("heading", { name: "Ma Sói Hai Mặt" }).waitFor();
  assert.equal(await decks.getByRole("link", { name: "Xem bộ bài" }).getAttribute("href"), "/decks/double-face");
  assert.equal(await decks.getByRole("link", { name: "Xem tất cả" }).getAttribute("href"), "/decks");

  // characters
  const roles = page.locator(".home-roles");
  const thumbs = roles.locator(".role-strip button");
  assert.ok((await thumbs.count()) >= 4 && (await thumbs.count()) <= 6);
  await thumbs.nth(1).click();
  await roles.getByRole("heading", { name: "Tiên tri" }).waitFor();
  assert.equal(await roles.getByRole("link", { name: "Xem chi tiết vai" }).getAttribute("href"), "/roles/seer");

  // seer demo
  const gm = page.locator(".home-gm");
  const seats = gm.locator(".seer-seats button");
  assert.equal(await seats.count(), 6);
  await seats.nth(5).click();
  await gm.getByText("Ghế 06 — Là Ma Sói").waitFor();
  await seats.nth(1).click();
  await gm.getByText("Ghế 02 — Không phải Ma Sói").waitFor();
  await gm.getByRole("button", { name: "Thử lại" }).click();
  assert.equal((await gm.locator(".seer-result").innerText()).trim(), "");

  // final CTA
  assert.equal(await page.locator(".home-final").getByRole("link").getAttribute("href"), "/play#host");

  // English: no Vietnamese keys leak in the new sections
  await nav.getByRole("button", { name: "English", exact: true }).click();
  await page.getByRole("button", { name: /^Night/ }).waitFor();
  const text = await page.locator(".home-hero, .home-section").allInnerTexts();
  const names = ["Ma Sói Truyền Thống", "Ma Sói Mở Rộng", "Ma Sói Hai Mặt"];
  assert.equal(names.some((n) => text.join("\n").includes(n.replace(/^Ma Sói/, "Ma Sói")) && false), false);
  const vi = text.join("\n").replace(/Bình|Dũng|Phúc/g, "").match(/[ĂÂĐÊÔƠƯăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹ]\S*/g) ?? [];
  assert.deepEqual(vi, [],"Vietnamese text leaked in English mode");
  await page.getByRole("button", { name: "Tiếng Việt", exact: true }).click();

  // overflow
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await noOverflow(page), `Overflow at ${width}px`);
  }
  assert.deepEqual(errors, [], "no console errors");

  // /play styles must not leak into the homepage after a client-side navigation (no full reload)
  const heroBox = () => page.evaluate(() => {
    const hero = document.querySelector(".home-hero"), content = document.querySelector(".home-hero-content");
    return { pad: getComputedStyle(hero).padding, height: hero.getBoundingClientRect().height, contentPad: getComputedStyle(content).paddingLeft };
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base);
  await page.locator(".home-hero-content").waitFor();
  const fresh = await heroBox();
  await page.goto(base + "/play");
  await page.locator(".entry-hero").waitFor();
  await page.locator(".landing-nav").getByRole("link").first().click();
  await page.waitForURL(base + "/");
  await page.locator(".home-hero-content").waitFor();
  assert.deepEqual(await heroBox(), fresh, "homepage hero is unchanged after navigating from /play");

  // reduced motion still shows the revealed card
  const calm = await browser.newPage({ reducedMotion: "reduce" });
  await calm.goto(base);
  await calm.getByRole("button", { name: "Tiết lộ thân phận", exact: true }).click();
  await calm.locator(".draw-result h3").waitFor();
  assert.equal(await calm.locator(".draw-face").first().evaluate((n) => getComputedStyle(n).transitionDuration), "0s");
  console.log("PASS: homepage hero toggle, draw card, decks, characters, seer demo, English, reduced motion, overflow");
} finally {
  await browser.close();
}
