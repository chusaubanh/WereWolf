import assert from "node:assert/strict";
import { chromium } from "playwright";
import { base, noOverflow } from "./helpers.mjs";

const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });
const problems = [];
const watch = (page) => {
  page.on("pageerror", (e) => problems.push(`pageerror ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console ${m.text()}`); });
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()} ${r.url()}`); });
};
const VIET = /[ĂÂĐÊÔƠƯăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹ]\S*/g;
const mainText = (page) => page.evaluate(() => {
  const root = document.querySelector("article, .support-page");
  const copy = root.cloneNode(true);
  copy.querySelectorAll("[lang=vi]").forEach((n) => n.remove());
  return copy.innerText;
});

try {
  // ---- HTTP sweep: every role and deck from the sitemap, plus 404s ----
  const sitemap = await (await fetch(base + "/sitemap.xml")).text();
  const paths = [...sitemap.matchAll(new RegExp("<loc>([^<]*)</loc>", "g"))].map((m) => new URL(m[1]).pathname);
  const roleIds = paths.filter((p) => p.startsWith("/roles/")).map((p) => p.slice(7));
  const deckIds = paths.filter((p) => p.startsWith("/decks/")).map((p) => p.slice(7));
  assert.equal(roleIds.length, 53, "sitemap lists all 53 roles");
  assert.deepEqual(deckIds.sort(), ["classic", "double-face", "expanded"]);
  for (const path of ["/about", "/decks", "/features", "/how-to-play", "/support"]) assert.ok(paths.includes(path), `sitemap has ${path}`);
  for (const path of [...roleIds.map((id) => `/roles/${id}`), ...deckIds.map((id) => `/decks/${id}`)]) {
    assert.equal((await fetch(base + path)).status, 200, path);
  }
  for (const path of ["/roles/nope", "/decks/nope", "/roles/constructor"]) assert.equal((await fetch(base + path)).status, 404, path);
  // the full text guide is in the server HTML (no JS needed)
  const guideHtml = await (await fetch(base + "/how-to-play")).text();
  for (const needle of ["Trước khi bắt đầu", "Bỏ phiếu quanh bàn", "Một vòng chơi quanh bàn", "Câu hỏi thường gặp"]) assert.ok(guideHtml.includes(needle), needle);

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  watch(page);

  // ---- /decks and detail links ----
  await page.goto(base + "/decks");
  await page.getByRole("heading", { level: 1, name: "Mỗi bộ bài, một đêm khác biệt" }).waitFor();
  await page.waitForLoadState("networkidle");
  const covers = page.locator(".deck-covers button");
  assert.equal(await covers.count(), 3);
  await covers.nth(2).click();
  assert.equal(await covers.nth(2).getAttribute("aria-pressed"), "true");
  await page.getByRole("link", { name: /^Xem bộ bài/ }).click();
  await page.waitForURL(/\/decks\/double-face$/);
  await page.getByRole("heading", { level: 1, name: "Ma Sói Hai Mặt" }).waitFor();
  await page.getByText("Cơ chế Hai Mặt").waitFor();
  assert.equal(await page.getByRole("link", { name: /^Tạo phòng/ }).first().getAttribute("href"), "/play#host");
  assert.equal(await page.getByText("chọn bộ bài này trong sảnh", { exact: false }).count(), 1);
  assert.ok((await page.locator(".role-library-card a").count()) >= 8);
  assert.equal(await page.locator(".pub-presets").count(), 0, "double-face has no presets in the registry");
  await page.getByRole("navigation", { name: "Đường dẫn" }).getByRole("link", { name: "Bộ bài" }).click();
  await page.waitForURL(/\/decks$/);

  await page.goto(base + "/decks/classic");
  await page.getByRole("heading", { level: 1, name: "Ma Sói Truyền Thống" }).waitFor();
  await page.getByRole("heading", { name: "Bộ mẫu gợi ý" }).waitFor();
  for (const name of ["Cổ điển", "Nhập môn"]) await page.locator(".pub-presets").getByText(name, { exact: true }).waitFor();
  const first = page.locator(".role-library-card a").first();
  const roleHref = await first.getAttribute("href");
  assert.match(roleHref, /^\/roles\/[a-z]+$/);
  await page.waitForFunction(() => Object.keys(document.querySelector(".role-library-card a")).some((k) => k.startsWith("__react"))); // hydrated: the click is intercepted
  await first.click();
  await page.waitForURL(new URL(roleHref, base).href);
  // SPEC-10A: a card click opens the role as an overlay on the deck page; the full page is asserted via direct URLs below
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.waitForURL(/\/decks\/classic$/);
  await page.getByRole("heading", { level: 1, name: "Ma Sói Truyền Thống" }).waitFor();

  // ---- role detail ----
  await page.goto(base + "/roles/witch");
  await page.getByRole("heading", { level: 1, name: "Phù thủy" }).waitFor();
  assert.ok(await page.getByRole("img", { name: "Phù thủy" }).count() >= 1);
  assert.ok(await page.locator(".pub-rules li").count() >= 1);
  assert.equal(await page.getByRole("link", { name: "Ma Sói Truyền Thống" }).getAttribute("href"), "/decks/classic");
  await page.getByRole("navigation", { name: "Đường dẫn" }).getByRole("link", { name: "Nhân vật" }).click();
  await page.waitForURL(/\/features$/);
  await page.goto(base + "/roles/seer");
  await page.getByRole("heading", { level: 1, name: "Tiên tri" }).waitFor();
  // broken art falls back to the role name, not the card back
  const broken = await browser.newPage();
  await broken.route((url) => url.href.includes("witch.webp"), (route) => route.abort()); // matches the /_next/image URL too
  await broken.goto(base + "/roles/witch");
  await broken.locator(".pub-art-missing").waitFor();
  assert.equal(await broken.locator(".pub-art img").count(), 0);
  await broken.close();

  // ---- archive ----
  await page.goto(base + "/features");
  await page.getByRole("heading", { level: 1, name: "Nhân vật" }).waitFor();
  const cards = page.locator(".role-library-card");
  assert.equal(await cards.count(), 53);
  const search = page.getByRole("searchbox", { name: "Tìm lá bài" });
  await search.fill("phu thuy");
  await page.getByRole("heading", { name: "Phù thủy", exact: true }).waitFor();
  assert.ok((await cards.count()) >= 1 && (await cards.count()) < 5);
  await search.fill("witch");
  await page.getByRole("heading", { name: "Phù thủy", exact: true }).waitFor();
  await search.fill("");
  await page.getByRole("button", { name: /^Phe Dân làng/ }).click();
  await page.getByRole("button", { name: /^Ma Sói Hai Mặt/ }).click();
  await page.waitForFunction(() => document.querySelectorAll(".role-library-card").length === 7);
  assert.equal(new URL(page.url()).search, "?faction=village&deck=double-face");
  assert.equal(await page.locator('[data-role-id="cupid"]').count(), 0);
  await page.getByRole("button", { name: /^Phe thứ ba/ }).click();
  await page.locator('[data-role-id="cupid"]').waitFor();
  assert.equal(await cards.count(), 1);
  await page.getByRole("button", { name: /^Phe Ma Sói/ }).click();
  await page.getByText("Không có lá bài nào khớp với bộ lọc.").waitFor();
  assert.equal(await cards.count(), 0);
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page.getByText("No cards match your filters.", { exact: false }).waitFor();
  assert.equal(new URL(page.url()).search, "?faction=wolf&deck=double-face", "language change keeps filters");
  await page.getByRole("button", { name: "Tiếng Việt", exact: true }).click();
  await page.getByRole("button", { name: "Xóa bộ lọc" }).click();
  await page.waitForFunction(() => document.querySelectorAll(".role-library-card").length === 53);
  assert.equal(new URL(page.url()).search, "");
  await page.goto(base + "/features?faction=wolf&deck=expanded");
  await page.waitForFunction(() => document.querySelectorAll(".role-library-card").length === 8);
  assert.equal(await page.getByRole("button", { name: /Phe Ma Sói/ }).getAttribute("aria-pressed"), "true");
  await page.goto(base + "/features?faction=zzz&deck=nope");
  await page.waitForTimeout(300);
  assert.equal(await cards.count(), 53, "unknown query values are ignored");
  // art loads (force the lazy images)
  await page.locator("img[loading=lazy]").evaluateAll((a) => a.forEach((i) => { i.loading = "eager"; }));
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 20000 });

  // ---- about: faction explorer by keyboard ----
  await page.goto(base + "/about");
  await page.getByRole("heading", { level: 1 }).waitFor();
  const wolf = page.getByRole("button", { name: /Phe Ma Sói/ });
  await wolf.focus();
  await page.keyboard.press("Enter");
  assert.equal(await wolf.getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator(".faction-body").getAttribute("data-team"), "wolf");
  assert.equal(await page.locator(".faction-body").getByRole("link", { name: /^Xem tất cả/ }).getAttribute("href"), "/features?faction=wolf");
  const solo = page.getByRole("button", { name: /Phe thứ ba/ });
  await solo.focus();
  await page.keyboard.press("Space");
  assert.equal(await solo.getAttribute("aria-pressed"), "true");
  await page.getByText("chỉ để trình bày", { exact: false }).waitFor();
  assert.equal(await page.locator("body").innerText().then((s) => /Guided|Thao tác trên điện thoại/.test(s)), false);

  // ---- tutorial ----
  await page.goto(base + "/how-to-play");
  const indicator = page.locator(".tutorial-panel .home-kicker");
  const steps = page.locator(".tutorial-steps button");
  assert.equal(await steps.count(), 6);
  for (const view of ["Người chơi", "Quản trò"]) {
    await page.getByRole("button", { name: view, exact: true }).click();
    await steps.first().click();
    for (let n = 1; n <= 6; n++) {
      assert.ok((await indicator.innerText()).includes(`0${n} / 06`));
      if (n < 6) await page.locator(".tutorial-nav .primary").click();
    }
    assert.equal(await page.locator(".tutorial-nav a").getAttribute("href"), view === "Người chơi" ? "/play" : "/play#host");
    await page.getByRole("button", { name: /Trước/ }).click();
    assert.match(await indicator.innerText(), /05 \/ 06/);
  }
  await steps.nth(2).click();
  await page.getByRole("button", { name: "Người chơi", exact: true }).click();
  await page.getByText("Nhắm mắt, thức dậy khi được gọi").waitFor();
  await page.getByRole("button", { name: "Quản trò", exact: true }).click();
  await page.getByText("Gọi vai, ghi nhận hành động").waitFor();
  assert.match(await indicator.innerText(), /03 \/ 06/, "switching view keeps the step");
  await page.getByRole("img", { name: "Màn hình quản trò đang gọi Tiên tri trong đêm" }).waitFor();

  // ---- support ----
  await page.goto(base + "/support");
  const qr = page.getByRole("img", { name: "Mã VietQR để mời tác giả một ly cà phê" });
  await qr.waitFor();
  assert.ok(await qr.evaluate((img) => img.complete && img.naturalWidth > 0));
  assert.equal(await qr.getAttribute("src"), "/support-coffee-qr.png");
  assert.equal(await page.getByRole("link", { name: /Góp ý qua Facebook/ }).getAttribute("href"), "https://www.facebook.com/phuong.do.1309/");
  assert.equal(await page.locator('a[href*="github.com"]').count(), 0, "no GitHub links on public pages");
  assert.equal(await page.getByRole("link", { name: /Quay lại chơi/ }).getAttribute("href"), "/play");
  assert.equal((await page.request.get(base + "/support-coffee-qr.png")).status(), 200);

  // ---- English on every page: no Vietnamese leaks ----
  const pagesToCheck = ["/decks", "/decks/double-face", "/decks/expanded", "/roles/witch", "/roles/seer", "/roles/wolf", "/features", "/about", "/how-to-play", "/support"];
  const en = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  watch(en);
  await en.addInitScript(() => localStorage.setItem("masoi:language", "en"));
  for (const path of pagesToCheck) {
    await en.goto(base + path);
    await en.getByRole("heading", { level: 1 }).first().waitFor();
    await en.waitForTimeout(200);
    const leaks = (await mainText(en)).match(VIET) ?? [];
    assert.deepEqual(leaks, [], `Vietnamese leaked in English on ${path}`);
  }
  for (const guide of [page, en]) {
    await guide.setViewportSize({ width: 390, height: 844 });
    await guide.emulateMedia({ reducedMotion: "reduce" });
    await guide.goto(base + "/how-to-play");
    await guide.waitForFunction(lang => document.documentElement.lang === lang, guide === en ? "en" : "vi");
    await guide.evaluate(() => document.fonts.ready);
    const nav = await guide.locator(".tutorial-nav").boundingBox();
    assert.ok(nav && nav.y + nav.height <= 844, "First step navigation fits the phone");
    await guide.setViewportSize({ width: 360, height: 640 });
    const jump = guide.locator(".guide-jump select");
    assert.equal(await jump.locator("option").count(), 6);
    assert.ok((await jump.boundingBox()).height >= 44);
    await jump.selectOption("1");
    const card = guide.locator(".guide-card");
    await card.focus();
    await guide.keyboard.down("Space");
    assert.equal(await card.getAttribute("aria-pressed"), "true");
    await guide.keyboard.up("Space");
    assert.equal(await card.getAttribute("aria-pressed"), "false");
    const box = await card.boundingBox();
    await guide.mouse.move(box.x + 20, box.y + 20);
    await guide.mouse.down();
    assert.equal(await card.getAttribute("aria-pressed"), "true");
    await guide.mouse.move(0, 0);
    await guide.mouse.up();
    assert.equal(await card.getAttribute("aria-pressed"), "false");
    for (const item of await guide.locator(".guide-reference").all()) {
      await item.locator(":scope > summary").click();
      assert.ok(await item.evaluate(el => el.open));
      await item.locator(":scope > summary").click();
    }
    assert.equal(await guide.locator(".tutorial-line").evaluate(el => getComputedStyle(el).animationName), "none");
  }
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await en.close();

  // ---- overflow at five widths on every page (including a 404) ----
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/decks", "/decks/classic", "/decks/double-face", "/roles/witch", "/roles/mason", "/features", "/about", "/how-to-play", "/support"]) {
      await page.goto(base + path);
      await page.getByRole("heading", { level: 1 }).first().waitFor();
      assert.ok(await noOverflow(page), `Overflow at ${width}px on ${path}`);
    }
    const missing = await browser.newPage({ viewport: { width, height: 900 } });
    await missing.goto(base + "/roles/nope");
    await missing.getByRole("link", { name: "Về danh sách nhân vật" }).waitFor();
    assert.ok(await noOverflow(missing), `Overflow at ${width}px on /roles/nope`);
    assert.equal(await missing.getByRole("link", { name: "Về danh sách nhân vật" }).getAttribute("href"), "/features");
    await missing.goto(base + "/decks/nope");
    assert.equal(await missing.getByRole("link", { name: "Về danh sách bộ bài" }).getAttribute("href"), "/decks");
    await missing.close();
  }

  const real = problems;
  assert.deepEqual(real, [], "no console errors and no 4xx responses");
  console.log("PASS: decks, deck/role detail + 404, archive filters and query, about factions, tutorial, support, English, overflow");
} finally {
  await browser.close();
}
