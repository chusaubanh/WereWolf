import { chromium } from "playwright";
const browser = await chromium.launch();
for (const w of [900, 1024, 1280, 1440]) {
  const page = await browser.newPage({ viewport: { width: w, height: 800 }, reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:3000/features", { waitUntil: "load" });
  await page.waitForFunction(() => Object.keys(document.querySelector(".role-library-card a")).some((k) => k.startsWith("__react")));
  await page.locator('[data-role-id="seer"] a').click();
  await page.getByRole("dialog").waitFor();
  await page.waitForFunction(() => document.querySelector("dialog img")?.complete);
  await page.screenshot({ path: `screenshots/spec10a/after/art-column-${w}.png` });
  await page.close();
}
await browser.close();
