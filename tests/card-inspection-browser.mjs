import assert from "node:assert/strict";
import { chromium } from "playwright";
import { base } from "./helpers.mjs";

// SPEC-10A: card inspection overlay. Selectors are role/label based and scoped to the dialog; no fixed sleeps.
const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });
const problems = [];
const watch = (page) => {
  page.on("pageerror", (e) => problems.push(`pageerror ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console ${m.text()}`); });
};
const newPage = async (viewport = { width: 1440, height: 900 }, options = {}) => {
  const page = await browser.newPage({ viewport, reducedMotion: "reduce", ...options });
  watch(page);
  return page;
};
const card = (page, id) => page.locator(`[data-role-id="${id}"] a`);
const dialog = (page) => page.getByRole("dialog");
const openList = async (page, path = "/features") => {
  await page.goto(base + path);
  await page.locator(".role-library-card a").first().waitFor();
  // wait for hydration: React tags its DOM nodes once it is attached, so the first click is not a plain link click
  await page.waitForFunction(() => Object.keys(document.querySelector(".role-library-card a")).some((k) => k.startsWith("__react")));
};
const open = async (page, id) => {
  await card(page, id).click();
  await page.waitForURL(`${base}/roles/${id}`);
  await dialog(page).waitFor();
};
const scrolledTo = async (page, y) => {
  await page.evaluate((top) => scrollTo(0, top), y);
  await page.waitForFunction((top) => Math.abs(scrollY - top) < 2, y);
};
const lockedStyle = (page) => page.evaluate(() => document.body.getAttribute("style") ?? "");

try {
  // ---- T01: one dialog, right content, canonical URL ----
  const page = await newPage();
  await openList(page);
  const bodyStyle = await lockedStyle(page);
  await open(page, "seer");
  assert.equal(await page.locator("dialog[open]").count(), 1);
  const d = dialog(page);
  assert.equal(await d.getAttribute("aria-labelledby"), "ci-title");
  await page.getByRole("dialog", { name: "Tiên tri" }).waitFor();
  await d.getByText("Phe Dân làng", { exact: true }).waitFor();
  await d.getByText("Seer", { exact: true }).waitFor();
  await d.getByRole("heading", { name: "Luật chi tiết" }).waitFor();
  assert.ok((await d.locator(".pub-rules li").count()) >= 1);
  await d.getByRole("img", { name: "Tiên tri" }).first().waitFor();
  assert.equal(await d.getByRole("link", { name: "Ma Sói Truyền Thống" }).getAttribute("href"), "/decks/classic");
  assert.equal(await d.getByRole("link", { name: /^Mở trang đầy đủ/ }).getAttribute("href"), "/roles/seer");
  assert.equal(await d.locator("h1").count(), 0, "the overlay has no second h1");

  // ---- T08: focus starts in the dialog, Tab / Shift+Tab never leave it, the page behind is inert ----
  const inside = () => page.evaluate(() => !!document.activeElement?.closest("dialog"));
  assert.ok(await inside(), "initial focus is inside");
  for (let i = 0; i < 25; i++) { await page.keyboard.press("Tab"); assert.ok(await inside(), `Tab ${i}`); }
  for (let i = 0; i < 25; i++) { await page.keyboard.press("Shift+Tab"); assert.ok(await inside(), `Shift+Tab ${i}`); }
  assert.equal(await page.evaluate(() => { const nav = document.querySelector("header a"); const r = nav.getBoundingClientRect(); return document.elementFromPoint(r.x + 4, r.y + 4) !== nav; }), true, "background is not clickable");
  // screen readers: the page behind is out of the accessibility tree (native modal dialog), not just covered
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  const behind = nodes.filter((n) => n.role?.value === "link" && !n.ignored && !n.name?.value.includes("Mở trang") && !["Ma Sói Truyền Thống", "Ma Sói Mở Rộng", "Ma Sói Hai Mặt"].includes(n.name?.value));
  const reachable = behind.filter((n) => /Chơi ngay|Bộ bài|Hướng dẫn|Ủng hộ/.test(n.name?.value ?? ""));
  assert.deepEqual(reachable.map((n) => n.name.value), [], "nav links are hidden from assistive tech while the overlay is open");
  assert.match(await lockedStyle(page), /position: fixed/, "page scroll is locked");

  // ---- Escape closes, focus returns to the card, scroll lock is gone ----
  await page.keyboard.press("Escape");
  await page.waitForURL(`${base}/features`);
  await dialog(page).waitFor({ state: "detached" });
  assert.equal(await lockedStyle(page), bodyStyle, "body style restored exactly");
  assert.equal(await page.evaluate(() => document.activeElement?.closest("[data-role-id]")?.getAttribute("data-role-id")), "seer", "focus is back on the card");

  // ---- T02: filter + deck + search + scroll survive open and close (X, Back and Escape) ----
  await page.getByRole("button", { name: /^Phe Dân làng/ }).click();
  await page.getByRole("button", { name: /^Ma Sói Mở Rộng/ }).click();
  await page.getByRole("searchbox", { name: "Tìm lá bài" }).fill("t");
  await page.waitForFunction(() => location.search === "?faction=village&deck=expanded");
  const total = await page.locator(".role-library-card").count();
  assert.ok(total >= 3 && total < 53);
  const ids = await page.locator(".role-library-card").evaluateAll((els) => els.map((el) => el.getAttribute("data-role-id")));
  const target = ids[ids.length - 1];
  await card(page, target).scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  assert.ok(y > 100);
  for (const how of ["x", "back", "escape"]) {
    await open(page, target);
    assert.equal(await page.evaluate(() => scrollY), 0, "locked page reports 0 while the overlay is open");
    if (how === "x") await dialog(page).getByRole("button", { name: "Đóng" }).click();
    else if (how === "back") await page.goBack();
    else await page.keyboard.press("Escape");
    await page.waitForURL(`${base}/features?faction=village&deck=expanded`);
    await dialog(page).waitFor({ state: "detached" });
    assert.equal(await page.evaluate(() => scrollY), y, `scroll restored (${how})`);
    assert.equal(await page.getByRole("searchbox", { name: "Tìm lá bài" }).inputValue(), "t");
    assert.deepEqual(await page.locator(".role-library-card").evaluateAll((els) => els.map((el) => el.getAttribute("data-role-id"))), ids, "same list, same order");
    assert.equal(await page.getByRole("button", { name: /Phe Dân làng/ }).getAttribute("aria-pressed"), "true");
    assert.equal(await lockedStyle(page), bodyStyle);
    assert.equal(await page.evaluate(() => document.activeElement?.closest("[data-role-id]")?.getAttribute("data-role-id")), target, `focus back on the card (${how})`);
  }
  // a filter change after closing still updates the URL (history.replaceState keeps working with the router)
  await page.getByRole("button", { name: /^Phe Ma Sói/ }).click();
  await page.waitForFunction(() => location.search === "?faction=wolf&deck=expanded");
  await open(page, (await page.locator(".role-library-card").first().getAttribute("data-role-id")));
  await page.goBack();
  await page.waitForURL(`${base}/features?faction=wolf&deck=expanded`);
  await dialog(page).waitFor({ state: "detached" });
  await page.goForward();
  await dialog(page).waitFor();
  await page.goBack();
  await dialog(page).waitFor({ state: "detached" });
  await page.close();

  // ---- T05: direct URL / refresh show the full page, modifier clicks keep native behaviour ----
  const direct = await newPage();
  await direct.goto(base + "/roles/seer");
  await direct.getByRole("heading", { level: 1, name: "Tiên tri" }).waitFor();
  assert.equal(await direct.locator("dialog").count(), 0);
  await direct.reload();
  await direct.getByRole("heading", { level: 1, name: "Tiên tri" }).waitFor();
  assert.equal(await direct.locator("dialog").count(), 0);
  // related cards on the full page are plain anchors (a soft navigation would be intercepted into an overlay)
  const relatedHref = await direct.locator(".pub-related a").first().getAttribute("href");
  await direct.locator(".pub-related a").first().click();
  await direct.waitForURL(base + relatedHref);
  await direct.getByRole("heading", { level: 1 }).waitFor();
  assert.equal(await direct.locator("dialog").count(), 0, "related link on the full page does not open an overlay");
  await direct.close();

  const modifier = await newPage();
  await openList(modifier);
  const [tab] = await Promise.all([modifier.context().waitForEvent("page"), card(modifier, "witch").click({ modifiers: ["ControlOrMeta"] })]);
  await tab.waitForURL(`${base}/roles/witch`);
  await tab.getByRole("heading", { level: 1, name: "Phù thủy" }).waitFor();
  assert.equal(await tab.locator("dialog").count(), 0);
  assert.equal(modifier.url(), `${base}/features`);
  assert.equal(await modifier.locator("dialog").count(), 0);
  await tab.close();
  const [shifted] = await Promise.all([modifier.context().waitForEvent("page"), card(modifier, "guard").click({ modifiers: ["Shift"] })]);
  await shifted.waitForURL(`${base}/roles/guard`);
  assert.equal(await modifier.locator("dialog").count(), 0);
  await shifted.close();
  await modifier.close();

  // ---- T06: bad ids, links out of the overlay, no ghost overlay ----
  for (const path of ["/roles/nope", "/roles/constructor", "/zzz-nothing"]) assert.equal((await fetch(base + path)).status, 404, path);
  const out = await newPage();
  await openList(out, "/decks/classic");
  const deckCards = await out.locator(".role-library-card").count();
  assert.ok(deckCards >= 8);
  await open(out, "seer");
  await dialog(out).getByRole("link", { name: "Ma Sói Mở Rộng" }).click();
  await out.waitForURL(`${base}/decks/expanded`);
  await out.getByRole("heading", { level: 1, name: "Ma Sói Mở Rộng" }).waitFor();
  await out.locator("dialog").waitFor({ state: "detached" });
  assert.equal(await lockedStyle(out), bodyStyle);
  // history is [classic, seer overlay, expanded]: Back is the overlay again, a second Back is the deck page with no ghost
  await out.goBack();
  await out.waitForURL(`${base}/roles/seer`);
  await dialog(out).waitFor();
  await out.goBack();
  await out.waitForURL(`${base}/decks/classic`);
  await out.locator("dialog").waitFor({ state: "detached" });
  assert.equal(await lockedStyle(out), bodyStyle);
  await out.close();
  // programmatic soft navigation out of the overlay (nav links are inert behind it)
  const soft = await newPage();
  await openList(soft);
  await open(soft, "wolf");
  await soft.evaluate(() => window.next.router.push("/about"));
  await soft.waitForURL(`${base}/about`);
  await soft.getByRole("heading", { level: 1 }).waitFor();
  await soft.locator("dialog").waitFor({ state: "detached" });
  assert.equal(await lockedStyle(soft), bodyStyle);
  await soft.evaluate(() => window.next.router.push("/features"));
  await open(soft, "wolf");
  await soft.evaluate(() => window.next.router.push("/roles/nope"));
  await soft.waitForURL(`${base}/roles/nope`);
  await soft.getByText(/404|could not be found|Không tìm thấy/i).first().waitFor();
  await soft.close();
  // links to /roles from outside the list do a full navigation, not an overlay
  const about = await newPage();
  await about.goto(base + "/about");
  await about.getByRole("button", { name: /Phe Dân làng/ }).waitFor();
  await about.getByRole("link", { name: "Dân làng", exact: true }).first().click();
  await about.waitForURL(/\/roles\/villager$/);
  await about.getByRole("heading", { level: 1, name: "Dân làng" }).waitFor();
  assert.equal(await about.locator("dialog").count(), 0);
  await about.goto(base + "/");
  await about.locator('a[href^="/roles/"]').first().waitFor({ state: "attached" });
  const homeHref = await about.locator('a[href^="/roles/"]:not([href*="back"])').first().getAttribute("href");
  await about.locator(`a[href="${homeHref}"]`).first().scrollIntoViewIfNeeded();
  await about.locator(`a[href="${homeHref}"]`).first().click();
  await about.waitForURL(base + homeHref);
  await about.getByRole("heading", { level: 1 }).waitFor();
  assert.equal(await about.locator("dialog").count(), 0, "link from the home page opens the full page");
  await about.close();

  // ---- T10: widths, no overflow, the close button is always reachable and the rules fully readable ----
  for (const [width, height] of [[320, 640], [360, 740], [390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
    const p = await newPage({ width, height });
    await openList(p);
    await open(p, "witch");
    const m = await p.evaluate(() => {
      const dlg = document.querySelector("dialog[open]");
      const x = dlg.querySelector(".ci-close").getBoundingClientRect();
      const body = dlg.querySelector(".ci-body"), info = dlg.querySelector(".ci-info");
      const r = dlg.getBoundingClientRect();
      return {
        pageOverflow: document.documentElement.scrollWidth > innerWidth, dialogOverflow: dlg.scrollWidth > dlg.clientWidth || body.scrollWidth > body.clientWidth,
        closeInView: x.top >= 0 && x.right <= innerWidth && x.bottom <= innerHeight && x.width >= 44 && x.height >= 44,
        fits: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, infoScrolls: info.scrollHeight >= info.clientHeight,
      };
    });
    assert.deepEqual(m, { pageOverflow: false, dialogOverflow: false, closeInView: true, fits: true, infoScrolls: true }, `${width}x${height}`);
    // scroll the content to the very end: the last rule is reachable
    const lastRule = dialog(p).locator(".pub-rules li").last();
    await lastRule.scrollIntoViewIfNeeded();
    assert.ok(await lastRule.isVisible());
    await dialog(p).getByRole("button", { name: "Đóng" }).click();
    await p.waitForURL(`${base}/features`);
    await p.close();
  }

  // ---- T11: VI/EN, switching language while open keeps the session ----
  const lang = await newPage();
  await openList(lang);
  await open(lang, "seer");
  await dialog(lang).getByRole("button", { name: "English", exact: true }).click();
  await dialog(lang).getByRole("heading", { name: "Full rules" }).waitFor();
  await dialog(lang).getByRole("link", { name: /^Open full page/ }).waitFor();
  await lang.getByRole("dialog", { name: "Seer" }).waitFor();
  assert.equal(lang.url(), `${base}/roles/seer`);
  await dialog(lang).getByRole("button", { name: "Close" }).click();
  await lang.waitForURL(`${base}/features`);
  await lang.getByText("Showing 53 of 53 cards").waitFor();
  assert.equal(await lang.evaluate(() => document.documentElement.lang), "en");
  await lang.close();

  assert.deepEqual(problems, [], "no page errors or console errors");
  console.log("PASS: card inspection overlay: open, close, history, filters kept, focus, inert, modifier clicks, 404s, widths, VI/EN");
} finally {
  await browser.close();
}
