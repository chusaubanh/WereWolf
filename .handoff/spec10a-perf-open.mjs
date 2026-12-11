// usage: node spec10a-perf-open.mjs <base> <out.json>: click on a card -> dialog visible with its art decoded (median of 5)
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const [,, base, out] = process.argv;
const browser = await chromium.launch();
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const result = {};
for (const w of [390, 1440]) {
  const times = [];
  for (let i = 0; i < 5; i++) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(base + "/features", { waitUntil: "networkidle" });
    await page.waitForFunction(() => Object.keys(document.querySelector(".role-library-card a")).some((k) => k.startsWith("__react")));
    const ms = await page.evaluate(async () => {
      const t0 = performance.now();
      document.querySelector('[data-role-id="seer"] a').click();
      await new Promise((resolve) => { const tick = () => { const img = document.querySelector("dialog[open] img"); if (img && img.complete && img.naturalWidth > 0) resolve(); else requestAnimationFrame(tick); }; tick(); });
      return performance.now() - t0;
    });
    times.push(Math.round(ms));
    await ctx.close();
  }
  result[`open@${w}`] = { medianMs: median(times), runs: times };
}
await browser.close();
writeFileSync(out, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
