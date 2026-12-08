import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.WEREWOLF_TEST_URL ?? "http://localhost:3000";
const browser = await chromium.launch({
  executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE,
});

async function verifyLayout(page, width) {
  assert.equal(await page.locator("h1").count(), 1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Overflow at ${width}px`);
}

try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(base);
    await verifyLayout(page, width);
    assert.equal(await page.locator(".landing-intro").evaluate(node => getComputedStyle(node).animationName), "none");
    for (const [name, href] of [["Vào phòng", "/play"], ["Tạo phòng", "/play#host"]]) {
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
  assert.equal(await sound.getAttribute("aria-pressed"), "true");

  for (const [label, path] of [["Giới thiệu", "/about"], ["Chức năng", "/features"], ["Hướng dẫn", "/how-to-play"], ["Ủng hộ", "/support"]]) {
    await page.getByRole("navigation", { name: "Điều hướng trang chủ" }).getByRole("link", { name: label, exact: true }).click();
    await page.waitForURL(new URL(path, base).href);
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
  await page.getByRole("button", { name: "Tạo phòng", exact: true }).click();
  await page.waitForURL(/\/host\/[A-Z0-9]{4}$/);
  await page.getByRole("heading", { name: "Sảnh chờ", exact: true }).waitFor();
  const code = new URL(page.url()).pathname.split("/").at(-1);
  await page.getByRole("img", { name: `QR vào phòng ${code}`, exact: true }).waitFor();
  const invitation = await page.getByRole("textbox", { name: "Link vào phòng" }).inputValue();
  assert.equal(new URL(invitation).pathname, `/p/${code}`);

  const guest = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await guest.goto(base + "/play");
  await guest.getByRole("button", { name: "English", exact: true }).click();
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

  await guest.goto(base + "/features");
  const search = guest.getByRole("searchbox", { name: "Search cards" });
  await search.fill("ban soi");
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
