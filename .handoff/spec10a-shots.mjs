import { chromium } from "playwright";
const [,, base, outDir] = process.argv;
const browser = await chromium.launch();
const pages = [["features", "/features"], ["features-village", "/features?faction=village"], ["deck-classic", "/decks/classic"], ["role-seer", "/roles/seer"]];
for (const w of [390, 1440]) {
  const page = await browser.newPage({ viewport: { width: w, height: 900 }, reducedMotion: "reduce" });
  for (const [name, path] of pages) {
    await page.goto(base + path, { waitUntil: "networkidle" });
    await page.locator("img[loading=lazy]").evaluateAll((a) => a.forEach((i) => { i.loading = "eager"; }));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${outDir}/${name}-${w}.png`, fullPage: false });
  }
  await page.close();
}
await browser.close();
