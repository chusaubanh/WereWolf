// usage: node spec10a-perf.mjs <base> <out.json>  (production build; Chromium)
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const [,, base, out] = process.argv;
const browser = await chromium.launch();
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const result = {};
for (const path of ["/features", "/decks/classic"]) for (const w of [390, 1440]) {
  const runs = [];
  for (let i = 0; i < 3; i++) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
    const page = await ctx.newPage();
    let js = 0, img = 0, requests = 0;
    const client = await ctx.newCDPSession(page);
    await client.send("Network.enable");
    const types = new Map();
    client.on("Network.responseReceived", (e) => types.set(e.requestId, e.type));
    client.on("Network.loadingFinished", (e) => {
      requests++;
      const t = types.get(e.requestId);
      if (t === "Script") js += e.encodedDataLength;
      if (t === "Image") img += e.encodedDataLength;
    });
    await page.addInitScript(() => {
      window.__lcp = 0; window.__cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(base + path, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    const m = await page.evaluate(() => ({ lcp: window.__lcp, cls: window.__cls }));
    runs.push({ ...m, jsBytes: js, imageBytes: img, requests });
    await ctx.close();
  }
  result[`${path}@${w}`] = { median: Object.fromEntries(Object.keys(runs[0]).map((k) => [k, median(runs.map((r) => r[k]))])), runs };
}
await browser.close();
writeFileSync(out, JSON.stringify(result, null, 2));
console.log(JSON.stringify(Object.fromEntries(Object.entries(result).map(([k, v]) => [k, v.median])), null, 1));
