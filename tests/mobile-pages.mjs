import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { base } from "./helpers.mjs";

// Run against a local production build. Room routes require the separate game fixtures.
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
const { routes } = JSON.parse(readFileSync(".next/prerender-manifest.json", "utf8"));
const pages = Object.keys(routes).filter(path => !path.includes(".") && !path.startsWith("/_"));
const missing = ["/roles/invalid", "/decks/invalid", "/missing"];
const phones = [[320,568], [360,640], [390,844], [430,932], [844,390]];
const browser = await chromium.launch();
const errors = [];

async function check(page, label, selector) {
  const problems = await page.evaluate(async selector => {
    const root = selector ? document.querySelector(selector) : document.scrollingElement;
    await document.fonts.ready;
    const issues = [];
    for (let y = 0; y < root.scrollHeight; y += Math.max(1, Math.floor(root.clientHeight * .8))) {
      root.scrollTo({ top: y, behavior: "instant" });
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (root.scrollTop + root.clientHeight >= root.scrollHeight - 1) break;
    }
    if (root.scrollWidth > root.clientWidth + 1) issues.push("horizontal overflow");
    const scope = root.closest("dialog") || root;
    for (const el of scope.querySelectorAll("a[href], button, select, summary, input, textarea")) {
      if (!el.checkVisibility({ visibilityProperty: true })) continue;
      const target = el.matches('[type=radio],[type=checkbox]') ? el.labels?.[0] ?? el : el;
      const { width, height } = target.getBoundingClientRect();
      if (width < 44 || height < 44) issues.push(el.tagName + "." + el.className + " under 44px");
      if (el.matches("select, input[type=text], input[type=search], textarea") &&
          parseFloat(getComputedStyle(el).fontSize) < 16) issues.push("small input");
    }
    root.scrollTo({ top: 0, behavior: "instant" });
    return issues;
  }, selector);
  if (problems.length) errors.push([label, problems]);
}

try {
  await Promise.all(["vi", "en"].map(async lang => {
    const page = await browser.newPage({ isMobile: true, hasTouch: true, reducedMotion: "reduce" });
    page.on("pageerror", error => errors.push([page.url(), error.message]));
    await page.addInitScript(value => localStorage.setItem("masoi:language", value), lang);
    for (const path of [...pages, ...missing]) {
      const res = await page.goto(base + path, { waitUntil: "domcontentloaded" });
      assert.equal(res.status(), missing.includes(path) ? 404 : 200, path);
      if (res.ok()) await page.waitForFunction(value => document.documentElement.lang === value, lang);
      for (const [width, height] of phones) {
        await page.setViewportSize({ width, height });
        await check(page, lang + " " + path + " " + width);
      }
    }

    await page.goto(base + "/features");
    await page.waitForFunction(value => document.documentElement.lang === value, lang);
    const cards = page.locator(".role-library-card a");
    const paths = await cards.evaluateAll(links => links.map(link => link.pathname));
    assert.deepEqual([...paths].sort(), pages.filter(p => p.startsWith("/roles/")).sort());
    await cards.first().tap();
    const dialog = page.locator("dialog.card-inspect[open]");
    for (const [index, path] of paths.entries()) {
      await page.waitForURL(base + path);
      await dialog.getByText((index + 1) + " / " + paths.length, { exact: true }).waitFor();
      for (const [width,height] of [phones[0], phones[4]]) {
        await page.setViewportSize({ width, height });
        await check(page, lang + " modal " + path + " " + width, ".ci-body");
      }
      if (index + 1 < paths.length) await dialog.locator(".ci-nav").last().tap();
    }
    await dialog.locator(".ci-close").tap();
    await page.waitForURL(base + "/features");
    console.log(lang, pages.length, "pages,", missing.length, "404s,", paths.length, "modals");
  }));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
