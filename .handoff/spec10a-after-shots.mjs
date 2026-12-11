import { chromium } from "playwright";
const base = process.argv[2] ?? "http://127.0.0.1:3000";
const out = "screenshots/spec10a/after";
const browser = await chromium.launch();
const ready = (page) => page.waitForFunction(() => Object.keys(document.querySelector(".role-library-card a")).some((k) => k.startsWith("__react")));
const art = (page) => page.waitForFunction(() => { const i = document.querySelector("dialog img"); return !i || (i.complete && i.naturalWidth > 0); });
for (const w of [390, 1440]) {
  const h = w === 390 ? 844 : 900;
  const page = await browser.newPage({ viewport: { width: w, height: h }, reducedMotion: "reduce" });
  await page.goto(base + "/features", { waitUntil: "load" }); await ready(page);
  await page.locator('[data-role-id="seer"] a').click();
  await page.getByRole("dialog").waitFor(); await art(page);
  await page.screenshot({ path: `${out}/overlay-features-${w}.png` });
  // long rules, scrolled so the rules and the nav bar are both visible
  await page.getByRole("dialog").getByRole("button", { name: "Đóng" }).click();
  await page.locator("dialog").waitFor({ state: "detached" });
  await page.locator('[data-role-id="cupid"] a').click();
  await page.getByRole("dialog").waitFor(); await art(page);
  await page.screenshot({ path: `${out}/overlay-long-rules-${w}.png` });
  await page.keyboard.press("Escape");
  // filtered list after closing (filters, search and scroll kept)
  await page.locator("dialog").waitFor({ state: "detached" });
  await page.getByRole("button", { name: /^Phe Dân làng/ }).click();
  await page.getByRole("searchbox", { name: "Tìm lá bài" }).fill("tien tri");
  await page.waitForFunction(() => document.querySelectorAll(".role-library-card").length < 10);
  const first = await page.locator(".role-library-card").first().getAttribute("data-role-id");
  await page.locator(`[data-role-id="${first}"] a`).click();
  await page.getByRole("dialog").waitFor(); await art(page);
  await page.screenshot({ path: `${out}/overlay-filtered-${w}.png` });
  // related card outside the filtered list
  const ids = await page.locator("dialog .pub-related li").evaluateAll((els) => els.map((e) => e.getAttribute("data-role-id")));
  const inList = await page.locator(".role-library-card:not(dialog *)").evaluateAll((els) => els.map((e) => e.getAttribute("data-role-id")));
  const out1 = ids.find((i) => !inList.includes(i));
  await page.locator(`dialog [data-role-id="${out1}"] a`).click();
  await page.waitForURL(`**/roles/${out1}`); await page.getByText("Ngoài danh sách đang xem").first().waitFor(); await art(page);
  await page.screenshot({ path: `${out}/overlay-related-outside-${w}.png` });
  await page.keyboard.press("Escape");
  await page.locator("dialog").waitFor({ state: "detached" });
  await page.screenshot({ path: `${out}/filtered-list-after-close-${w}.png` });
  await page.close();
}
// broken art
const b = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
await b.route((u) => u.href.includes("witch.webp"), (r) => r.abort());
await b.goto(base + "/features", { waitUntil: "load" }); await ready(b);
await b.locator('[data-role-id="witch"] a').click();
await b.getByRole("dialog").waitFor(); await b.locator("dialog .pub-art-missing").waitFor();
await b.screenshot({ path: `${out}/overlay-broken-art-1440.png` });
await browser.close();
