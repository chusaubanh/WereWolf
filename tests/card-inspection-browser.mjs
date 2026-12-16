import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { base } from "./helpers.mjs";

// SPEC-10A: card inspection overlay. Selectors are role/label based and scoped to the dialog; no fixed sleeps.
// WEREWOLF_BROWSER=webkit runs the same flows on WebKit (the accessibility-tree and CDP checks are Chromium only).
const isWebkit = process.env.WEREWOLF_BROWSER === "webkit";
const browser = isWebkit ? await webkit.launch() : await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });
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
// the scroll lock is released by an effect cleanup, which WebKit runs a tick after the node is gone: poll, do not sample
const unlockedStyle = { value: null };
const unlocked = (page) => page.waitForFunction((style) => (document.body.getAttribute("style") ?? "") === style, unlockedStyle.value);
const lockedStyle = (page) => page.evaluate(() => document.body.getAttribute("style") ?? "");

try {
  // ---- T01: one dialog, right content, canonical URL ----
  const page = await newPage();
  await openList(page);
  const bodyStyle = await lockedStyle(page);
  unlockedStyle.value = bodyStyle;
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
  const columnFit = await d.evaluate((element) => {
    const body = element.querySelector(".ci-body").getBoundingClientRect();
    const info = element.querySelector(".ci-info").getBoundingClientRect();
    return info.right <= body.right - 20 && info.left >= body.left;
  });
  assert.ok(columnFit, "SPEC-10B desktop columns stay inside dialog padding");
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
  if (!isWebkit) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  const behind = nodes.filter((n) => n.role?.value === "link" && !n.ignored && !n.name?.value.includes("Mở trang") && !["Ma Sói Truyền Thống", "Ma Sói Mở Rộng", "Ma Sói Hai Mặt"].includes(n.name?.value));
  const reachable = behind.filter((n) => /Chơi ngay|Bộ bài|Hướng dẫn|Ủng hộ/.test(n.name?.value ?? ""));
  assert.deepEqual(reachable.map((n) => n.name.value), [], "nav links are hidden from assistive tech while the overlay is open");
  }
  assert.match(await lockedStyle(page), /position: fixed/, "page scroll is locked");

  // ---- Escape closes, focus returns to the card, scroll lock is gone ----
  await page.keyboard.press("Escape");
  await page.waitForURL(`${base}/features`);
  await dialog(page).waitFor({ state: "detached" });
  await unlocked(page);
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
    await unlocked(page);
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
  await unlocked(out);
  // history is [classic, seer overlay, expanded]: Back is the overlay again, a second Back is the deck page with no ghost
  await out.goBack();
  await out.waitForURL(`${base}/roles/seer`);
  await dialog(out).waitFor();
  await out.goBack();
  await out.waitForURL(`${base}/decks/classic`);
  await out.locator("dialog").waitFor({ state: "detached" });
  await unlocked(out);
  await out.close();
  // programmatic soft navigation out of the overlay (nav links are inert behind it)
  const soft = await newPage();
  await openList(soft);
  await open(soft, "wolf");
  await soft.evaluate(() => window.next.router.push("/about"));
  await soft.waitForURL(`${base}/about`);
  await soft.getByRole("heading", { level: 1 }).waitFor();
  await soft.locator("dialog").waitFor({ state: "detached" });
  await unlocked(soft);
  await soft.close();
  // not watched: a soft navigation to a bad id is a 404 fetch, which production logs as a console error
  const bad = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await openList(bad);
  await open(bad, "wolf");
  await bad.evaluate(() => window.next.router.push("/roles/nope"));
  await bad.waitForURL(`${base}/roles/nope`);
  await bad.getByText(/404|could not be found|Không tìm thấy/i).first().waitFor();
  await bad.close();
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
    await p.waitForFunction(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(document.querySelector("dialog[open]").getAnimations().length === 0))))); // measure the settled layout
    await p.waitForFunction(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(document.querySelector("dialog[open]").getAnimations().length === 0))))); // measure the settled layout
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

  // ================= Phase C: browse =================
  const cardIds = (page) => page.locator(".role-library-card").evaluateAll((els) => els.map((el) => el.getAttribute("data-role-id")));
  const count = (page) => dialog(page).locator(".ci-count");
  const nextBtn = (page) => dialog(page).getByRole("button", { name: "Lá sau" });
  const prevBtn = (page) => dialog(page).getByRole("button", { name: "Lá trước" });
  const currentId = (page) => new URL(page.url()).pathname.split("/").pop();
  const historyLength = (page) => page.evaluate(() => history.length);

  // ---- T03: every deck browses exactly its own roles, in deck order ----
  for (const deckId of ["classic", "expanded", "double-face"]) {
    const p = await newPage();
    await openList(p, `/decks/${deckId}`);
    const expected = await cardIds(p);
    await open(p, expected[0]);
    await count(p).filter({ hasText: `1 / ${expected.length}` }).waitFor();
    assert.equal(await prevBtn(p).isDisabled(), true, `${deckId}: no previous at the start`);
    const seen = [expected[0]];
    for (let i = 1; i < expected.length; i++) {
      await nextBtn(p).click();
      await p.waitForURL(`${base}/roles/${expected[i]}`);
      await count(p).filter({ hasText: `${i + 1} / ${expected.length}` }).waitFor();
      seen.push(currentId(p));
    }
    assert.deepEqual(seen, expected, `${deckId}: deck order, nothing from outside the deck`);
    assert.equal(await nextBtn(p).isDisabled(), true, `${deckId}: no wrap at the end`);
    await p.keyboard.press("ArrowRight");
    assert.equal(currentId(p), expected.at(-1), "ArrowRight at the end stays put");
    await p.close();
  }

  // ---- T04: many Next/Prev presses are one history entry; Back returns to the source, Forward reopens the last card ----
  const hist = await newPage();
  await openList(hist);
  const before = await historyLength(hist);
  await open(hist, "villager");
  assert.equal(await historyLength(hist), before + 1, "opening adds one entry");
  for (let i = 0; i < 6; i++) await nextBtn(hist).click(), await hist.waitForFunction((n) => document.querySelector(".ci-count")?.textContent.startsWith(`${n} / `), i + 2);
  for (let i = 0; i < 2; i++) await prevBtn(hist).click(), await hist.waitForFunction((n) => document.querySelector(".ci-count")?.textContent.startsWith(`${n} / `), 6 - i);
  assert.equal(await historyLength(hist), before + 1, "Prev/Next replace the entry");
  const lastId = currentId(hist);
  await hist.goBack();
  await hist.waitForURL(`${base}/features`);
  await dialog(hist).waitFor({ state: "detached" });
  await hist.goForward();
  await hist.waitForURL(`${base}/roles/${lastId}`);
  await dialog(hist).waitFor();
  await count(hist).filter({ hasText: "5 / 53" }).waitFor();
  await nextBtn(hist).click();
  await count(hist).filter({ hasText: "6 / 53" }).waitFor();
  assert.equal(await historyLength(hist), before + 1);
  await hist.keyboard.press("ArrowLeft");
  await count(hist).filter({ hasText: "5 / 53" }).waitFor();
  await hist.close();

  // ---- T07: one result, edges, related outside the list ----
  const one = await newPage();
  await openList(one);
  await one.getByRole("searchbox", { name: "Tìm lá bài" }).fill("tien tri");
  await one.waitForFunction(() => document.querySelectorAll(".role-library-card").length < 53);
  const narrowed = await cardIds(one);
  assert.ok(narrowed.includes("seer") && narrowed.length >= 1);
  await open(one, "seer");
  assert.equal(await dialog(one).locator(".ci-foot").count(), narrowed.length > 1 ? 1 : 0);
  // related card is not in the filtered list: same overlay, no fake index, a way back, one history entry
  const relatedIds = await dialog(one).locator(".pub-related li").evaluateAll((els) => els.map((el) => el.getAttribute("data-role-id")));
  const outside = relatedIds.find((id) => !narrowed.includes(id));
  assert.ok(outside, "a related card outside the filtered list");
  const histBefore = await historyLength(one);
  await dialog(one).locator(`[data-role-id="${outside}"] a`).click();
  await one.waitForURL(`${base}/roles/${outside}`);
  assert.equal(await one.locator("dialog").count(), 1, "no stacked modal");
  await dialog(one).getByText("Ngoài danh sách đang xem").waitFor();
  assert.equal(await count(one).innerText(), "Ngoài danh sách đang xem", "no fake index");
  assert.equal(await dialog(one).getByRole("button", { name: "Lá sau" }).count(), 0);
  assert.equal(await historyLength(one), histBefore, "related replaces the entry");
  assert.equal(await one.locator("[data-role-id]:not(dialog [data-role-id])").count(), narrowed.length, "filters untouched behind the overlay");
  await dialog(one).getByRole("button", { name: /^Quay về Tiên tri/ }).click();
  await one.waitForURL(`${base}/roles/seer`);
  await count(one).filter({ hasText: `/ ${narrowed.length}` }).waitFor();
  await one.keyboard.press("Escape");
  await one.waitForURL(`${base}/features`);
  assert.equal(await one.getByRole("searchbox", { name: "Tìm lá bài" }).inputValue(), "tien tri");
  assert.deepEqual(await cardIds(one), narrowed);
  await one.close();
  // a list with exactly one card has no Prev/Next at all
  const single = await newPage();
  await openList(single);
  await single.getByRole("searchbox", { name: "Tìm lá bài" }).fill("piper");
  await single.waitForFunction(() => document.querySelectorAll(".role-library-card").length === 1);
  await open(single, "piper");
  assert.equal(await single.locator("dialog .ci-nav").count(), 0);
  await single.keyboard.press("ArrowRight");
  assert.equal(currentId(single), "piper");
  await single.close();
  // edges of a filtered list
  const edge = await newPage();
  await openList(edge, "/features?faction=solo");
  await edge.waitForFunction(() => document.querySelectorAll(".role-library-card").length < 53); // ?faction= is applied after hydration
  const solo = await cardIds(edge);
  await open(edge, solo[0]);
  assert.equal(await prevBtn(edge).isDisabled(), true);
  await edge.keyboard.press("ArrowLeft");
  assert.equal(currentId(edge), solo[0]);
  await edge.keyboard.press("ArrowRight");
  await edge.waitForURL(`${base}/roles/${solo[1]}`);
  await edge.close();

  // ---- T08 (arrows): not captured while typing ----
  // the dialog has no text field, so assert the guard directly: an input inside the dialog must keep its arrow keys
  const keys = await newPage();
  await openList(keys);
  await open(keys, "seer");
  await keys.evaluate(() => { const i = document.createElement("input"); i.id = "probe"; document.querySelector("dialog .ci-info").prepend(i); i.focus(); });
  await keys.keyboard.press("ArrowRight");
  assert.equal(currentId(keys), "seer", "arrow keys in an input do not change the card");
  await keys.close();

  // ---- T09: swipe on the art changes the card; vertical gestures, text and the screen edge do not ----
  const touch = await newPage({ width: 390, height: 844 }, { hasTouch: true });
  await openList(touch);
  await open(touch, "seer");
  const gesture = (page, selector, points, pointerType = "touch") => page.evaluate(([sel, pts, type]) => {
    const el = document.querySelector(sel);
    const fire = (kind, [x, y]) => el.dispatchEvent(new PointerEvent(kind, { bubbles: true, pointerId: 7, pointerType: type, isPrimary: true, clientX: x, clientY: y }));
    fire("pointerdown", pts[0]);
    for (const p of pts.slice(1)) fire("pointermove", p);
    fire("pointerup", pts.at(-1));
  }, [selector, points, pointerType]);
  const art = "dialog .ci-art img";
  await gesture(touch, art, [[200, 200], [180, 202], [140, 205], [100, 205]]);
  await touch.waitForURL(`${base}/roles/guard`);
  await gesture(touch, art, [[100, 200], [140, 203], [200, 205], [260, 205]]);
  await touch.waitForURL(`${base}/roles/seer`);
  await gesture(touch, art, [[200, 200], [200, 140], [198, 90]]);
  await gesture(touch, art, [[200, 200], [190, 215], [150, 280], [130, 300]]);
  await gesture(touch, art, [[8, 200], [60, 200], [120, 200]]);
  await gesture(touch, art, [[382, 200], [330, 200], [250, 200]]);
  await gesture(touch, art, [[200, 200], [195, 200], [180, 201]]);
  await gesture(touch, art, [[200, 200], [100, 200], [60, 200]], "mouse");
  await gesture(touch, "dialog .ci-info .ci-short", [[300, 500], [200, 500], [100, 500]]);
  assert.equal(currentId(touch), "seer", "vertical, edge, short, mouse and text gestures did not move");
  // real vertical scrolling of the rules still works
  await touch.locator("dialog .ci-body").evaluate((el) => { el.scrollTop = 300; });
  assert.ok(await touch.locator("dialog .ci-body").evaluate((el) => el.scrollTop > 0));
  await touch.close();

  // ---- T12: reduced motion has no animation; fast open / next / close leaves no lock or stuck focus ----
  const fast = await newPage();
  await openList(fast);
  const idsFast = await cardIds(fast);
  // in view first: Playwright scrolls a partly hidden target on click, which would move the baseline (fonts differ per OS)
  await card(fast, idsFast[2]).scrollIntoViewIfNeeded();
  const y0 = await fast.evaluate(() => scrollY);
  await card(fast, idsFast[2]).click();
  await dialog(fast).waitFor();
  assert.equal(await dialog(fast).evaluate((el) => getComputedStyle(el).animationName), "none", "reduced motion: no open animation");
  const stillCard = dialog(fast).locator(".ci-card");
  await stillCard.hover();
  assert.equal(await stillCard.evaluate((el) => getComputedStyle(el).transform), "none", "reduced motion: no card hover transform");
  await fast.keyboard.press("ArrowRight");
  await fast.keyboard.press("ArrowRight");
  await fast.keyboard.press("ArrowRight");
  await fast.keyboard.press("Escape");
  await fast.keyboard.press("Escape");
  await fast.waitForURL(`${base}/features`);
  await fast.locator("dialog").waitFor({ state: "detached" });
  await unlocked(fast);
  assert.equal(await fast.evaluate(() => scrollY), y0);
  assert.equal(await fast.evaluate(() => document.activeElement?.closest("[data-role-id]")?.getAttribute("data-role-id")), idsFast[2], "focus on the card that opened it");
  await fast.close();
  const animated = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });
  watch(animated);
  await openList(animated);
  await card(animated, "seer").click();
  await dialog(animated).waitFor();
  assert.equal(await dialog(animated).evaluate((el) => getComputedStyle(el).animationName), "ci-in", "normal motion: 200 ms open animation");
  await animated.close();

  // ---- T13: broken art falls back to the name, the rules stay readable, and a good card recovers ----
  const broken = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }); // not watched: the aborted image is the point
  await broken.route((url) => url.href.includes("witch.webp"), (route) => route.abort());
  await openList(broken);
  const order = await cardIds(broken);
  const w = order.indexOf("witch");
  await open(broken, order[w - 1]);
  await nextBtn(broken).click();
  await broken.waitForURL(`${base}/roles/witch`);
  await dialog(broken).locator(".pub-art-missing").waitFor();
  assert.equal(await dialog(broken).locator(".ci-art img").count(), 0);
  assert.ok((await dialog(broken).locator(".pub-rules li").count()) >= 1, "rules still readable");
  await nextBtn(broken).click();
  await broken.waitForURL(`${base}/roles/${order[w + 1]}`);
  await broken.waitForFunction(() => { const img = document.querySelector("dialog .ci-art img"); return img?.complete && img.naturalWidth > 0; });
  assert.equal(await dialog(broken).locator(".pub-art-missing").count(), 0, "next card does not inherit the failure");
  await prevBtn(broken).click();
  await dialog(broken).locator(".pub-art-missing").waitFor();
  await broken.close();

  // ---- T14: repeated open/close, Back during the animation, no listener leak, no history growth ----
  const loop = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });
  watch(loop);
  await loop.addInitScript(() => {
    const balance = (window.__listeners = {});
    for (const [name, target] of [["window", window], ["document", document]]) {
      const add = target.addEventListener.bind(target), remove = target.removeEventListener.bind(target);
      target.addEventListener = (type, fn, opts) => { balance[`${name}:${type}`] = (balance[`${name}:${type}`] ?? 0) + 1; return add(type, fn, opts); };
      target.removeEventListener = (type, fn, opts) => { balance[`${name}:${type}`] = (balance[`${name}:${type}`] ?? 0) - 1; return remove(type, fn, opts); };
    }
  });
  await openList(loop);
  const cycle = async (how) => {
    await card(loop, "seer").click();
    await dialog(loop).waitFor(); // mounted, the 200 ms open animation is still running
    if (how === "back") await loop.goBack();
    else { if (how === "x") await dialog(loop).getByRole("button", { name: "Đóng" }).click(); else await loop.keyboard.press("Escape"); }
    await loop.waitForURL(`${base}/features`);
    await loop.locator("dialog").waitFor({ state: "detached" });
  };
  await cycle("x");
  const baseline = await loop.evaluate(() => JSON.stringify(window.__listeners));
  const lenBefore = await historyLength(loop);
  for (let i = 0; i < 10; i++) await cycle(["x", "escape", "back"][i % 3]);
  assert.equal(await loop.evaluate(() => JSON.stringify(window.__listeners)), baseline, "window/document listeners are balanced after 10 cycles");
  await unlocked(loop);
  assert.equal(await historyLength(loop), lenBefore + 0, "history length is stable (Back pops, close pops)");
  await loop.close();

  // ---- neighbour art: at most two extra image preloads, none when the user asked to save data ----
  const preloads = async (saveData) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const p = await ctx.newPage();
    watch(p);
    if (saveData) await p.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true } }));
    await openList(p);
    const links = () => p.locator("link[rel=preload][as=image]").count();
    const idle = await links();
    await open(p, "guard");
    if (!saveData) await p.waitForFunction((n) => document.querySelectorAll("link[rel=preload][as=image]").length > n, idle);
    else await p.waitForTimeout(500); // nothing to wait for: prove the absence after the dialog settled
    const added = (await links()) - idle;
    await ctx.close();
    return added;
  };
  assert.equal(await preloads(false), 2, "previous and next art are warmed");
  assert.equal(await preloads(true), 0, "data saver: nothing extra is preloaded");

  // ---- one dialog element for the whole browse: no reopen, focus stays on Next, scroll behind is restored after Prev/Next ----
  const keep = await newPage();
  await openList(keep);
  const lowIds = await cardIds(keep);
  const low = lowIds[Math.floor(lowIds.length * 0.6)];
  await card(keep, low).scrollIntoViewIfNeeded();
  const keepY = await keep.evaluate(() => scrollY);
  assert.ok(keepY > 300);
  await open(keep, low);
  await keep.evaluate(() => { document.querySelector("dialog").dataset.mark = "same"; });
  await nextBtn(keep).click();
  await keep.waitForURL(`${base}/roles/${lowIds[lowIds.indexOf(low) + 1]}`);
  await count(keep).filter({ hasText: `${lowIds.indexOf(low) + 2} / ` }).waitFor();
  assert.equal(await keep.evaluate(() => document.querySelector("dialog").dataset.mark), "same", "Next does not remount the dialog");
  // Safari does not focus a button on click, so only Chromium can assert where focus went
  if (!isWebkit) assert.equal(await keep.evaluate(() => document.activeElement?.textContent?.trim()), "Tiếp", "focus stays on the Next button");
  await keep.keyboard.press("Escape");
  await keep.waitForURL(`${base}/features`);
  await keep.locator("dialog").waitFor({ state: "detached" });
  assert.equal(await keep.evaluate(() => scrollY), keepY, "scroll behind is restored after Prev/Next");
  await keep.close();

  // ---- card change transition: content slides in the press direction, none under reduced motion ----
  const swapAnim = async (reducedMotion) => {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion });
    watch(p);
    await openList(p);
    await open(p, "seer");
    assert.equal(await dialog(p).evaluate((el) => el.dataset.swap ?? ""), "", "first open: no swap animation");
    await p.keyboard.press("ArrowRight");
    await p.waitForURL(`${base}/roles/guard`);
    // The URL can change before React replaces the keyed role details.
    const info = p.locator('dialog[open][data-swap="next"] .ci-info:has(#ci-title:text-is("Bảo vệ"))');
    const name = await info.evaluate((el) => getComputedStyle(el).animationName);
    await p.close();
    return name;
  };
  assert.equal(await swapAnim("no-preference"), "ci-swap-next");
  assert.equal(await swapAnim("reduce"), "none");

  // ---- extra checks: zoom 200%, landscape phone, long EN text, reload of the overlay URL, JavaScript off ----
  const fitCheck = async (viewport, label) => {
    const p = await newPage(viewport);
    await openList(p);
    await open(p, "cupid");
    await p.waitForFunction(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(document.querySelector("dialog[open]").getAnimations().length === 0)))));
    const m = await p.evaluate(() => {
      const dlg = document.querySelector("dialog[open]"), x = dlg.querySelector(".ci-close").getBoundingClientRect();
      return { pageOverflow: document.documentElement.scrollWidth > innerWidth, dialogOverflow: dlg.scrollWidth > dlg.clientWidth, closeInView: x.top >= 0 && x.bottom <= innerHeight && x.right <= innerWidth };
    });
    assert.deepEqual(m, { pageOverflow: false, dialogOverflow: false, closeInView: true }, label);
    const last = dialog(p).locator(".pub-rules li").last();
    await last.scrollIntoViewIfNeeded();
    assert.ok(await last.isVisible(), `${label}: last rule reachable`);
    await p.close();
  };
  await fitCheck({ width: 720, height: 450 }, "200% zoom of 1440x900 (720x450 CSS px)");
  await fitCheck({ width: 844, height: 390 }, "landscape phone");
  const longEn = await newPage({ width: 390, height: 844 });
  await longEn.addInitScript(() => localStorage.setItem("masoi:language", "en"));
  await openList(longEn);
  await open(longEn, "pi");
  assert.equal(await longEn.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector("dialog").scrollWidth <= document.querySelector("dialog").clientWidth), true, "longest EN name does not overflow");
  await dialog(longEn).getByRole("heading", { level: 2 }).waitFor();
  await longEn.reload();
  await longEn.getByRole("heading", { level: 1 }).waitFor();
  assert.equal(await longEn.locator("dialog").count(), 0, "reloading the overlay URL shows the full page");
  await longEn.close();
  const noJs = await browser.newPage({ javaScriptEnabled: false });
  await noJs.goto(base + "/features");
  const noJsHref = await noJs.locator('[data-role-id="seer"] a').getAttribute("href");
  await noJs.goto(base + noJsHref);
  assert.ok((await noJs.content()).includes("Luật chi tiết"), "without JavaScript the card link reaches the full role page");
  await noJs.close();

  assert.deepEqual(problems, [], "no page errors or console errors");
  console.log("PASS: card inspection overlay: open, close, history, filters kept, focus, inert, modifier clicks, 404s, widths, VI/EN, deck browse, Prev/Next replace history, related outside the list, swipe, reduced motion, broken art, 10 open/close cycles");
} finally {
  await browser.close();
}
