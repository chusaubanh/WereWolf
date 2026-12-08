import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const base = process.env.WEREWOLF_TEST_URL ?? "http://localhost:3000";
const output = process.env.WEREWOLF_DECK_SCREENSHOTS;
if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });

async function call(token, body, code) {
  const response = await fetch(`${base}/api/room${body ? "" : `?code=${code}&game=1`}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "x-token": token },
    body: body && JSON.stringify(body),
  });
  const data = await response.json();
  assert.ok(response.ok, JSON.stringify(data));
  return data;
}

try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
    const en = viewport.width === 768;
    const t = (vi, english) => en ? english : vi;
    const { code, hostToken } = await call("", { action: "create", seatCount: 5 });
    const guests = Array.from({ length: 5 }, () => crypto.randomUUID());
    await Promise.all(guests.map((token, i) => call(token, { action: "seat", code, seat: i + 1, name: `Player ${i + 1}` })));
    const legacyKey = viewport.width === 390 ? `masoi:deck:${code}:${(await call(hostToken, undefined, code)).room.createdAt}` : null;
    const host = await browser.newPage({ viewport, reducedMotion: "reduce" });
    await host.addInitScript(({ code, hostToken, en, legacyKey }) => {
      localStorage.setItem(`masoi:host:${code}`, hostToken);
      localStorage.setItem("masoi:language", en ? "en" : "vi");
      if (legacyKey) localStorage.setItem(legacyKey, JSON.stringify({ composition: { wolf: 1, villager: 4 }, size: 5 }));
    }, { code, hostToken, en, legacyKey });
    await host.goto(`${base}/host/${code}`);
    const deck = host.locator(".advanced-deck");
    const button = (name) => deck.getByRole("button", { name, exact: true });
    const snap = async (name) => {
      assert.ok(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Overflow at ${viewport.width}: ${name}`);
      if (output) {
        await host.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await host.screenshot({ fullPage: true, path: join(output, `${viewport.width}-deck-${name}.png`) });
      }
    };
    const classic = button(t("Cổ điển", "Classic"));
    await classic.waitFor();
    if (legacyKey) await button("Khôi phục bộ bài từng lưu trên máy").click();
    await classic.focus();
    await host.keyboard.press("Space");
    assert.equal(await classic.getAttribute("aria-pressed"), "true");
    assert.equal(await deck.locator(".deck-metrics strong").nth(1).textContent(), legacyKey ? "5" : "0");
    if (legacyKey) host.once("dialog", (dialog) => dialog.accept());
    await button(t("Áp dụng bộ mẫu", "Apply preset")).click();
    const mode = deck.getByLabel(t("Chọn chế độ chơi", "Select game mode"));
    await mode.selectOption("guided");
    await deck.getByText(t("Bộ bài hợp lệ", "Valid deck"), { exact: true }).waitFor();
    await snap("valid");
    const removeVillager = button(t("Giảm vai · Dân làng", "Remove role · Villager"));
    await removeVillager.click();
    await deck.locator(".deck-issues .error").waitFor();
    assert.equal(await button(t("Chia vai ngẫu nhiên", "Deal roles at random")).count(), 0);
    await snap("error");
    await button(t("Thêm 1 lá Dân làng", "Add 1 Villager cards")).click();

    const search = deck.getByRole("searchbox", { name: t("Tìm vai", "Search roles"), exact: true });
    await search.fill(en ? "truong lang" : "mayor");
    await button(t("Thêm vai · Trưởng làng", "Add role · Mayor")).click();
    await search.fill("");
    await removeVillager.click();
    await deck.getByText(t("Cần quản trò điều hành trực tiếp", "Requires Host-assisted mode"), { exact: true }).waitFor();
    await mode.selectOption("manual");
    const acknowledge = deck.getByRole("checkbox", { name: t("Tôi đã xem các cảnh báo cho bộ bài này.", "I have reviewed the warnings for this deck.") });
    const review = button(t("Xem lại để chia bài", "Review deck"));
    await acknowledge.waitFor();
    assert.equal(await review.isDisabled(), true);
    await snap("warning");
    await acknowledge.check();
    await review.click();
    const deal = button(t("Chia vai ngẫu nhiên", "Deal roles at random"));
    await deal.waitFor();

    await call(guests[4], { action: "leave", code, gameNo: 0 });
    await call(crypto.randomUUID(), { action: "seat", code, gameNo: 0, seat: 5, name: "Replacement" });
    await deck.getByRole("status").filter({ hasText: t("Bộ bài hoặc danh sách ghế đã thay đổi.", "The deck or roster changed.") }).waitFor();
    assert.equal(await deal.count(), 0);
    assert.equal(await acknowledge.isChecked(), false);
    await host.reload();
    await button(t("Giảm vai · Trưởng làng", "Remove role · Mayor")).waitFor();
    assert.equal(await acknowledge.isChecked(), false);
    await acknowledge.check();
    await review.click();
    await deal.waitFor();
    let lost = false;
    await host.route("**/api/room", async (route) => {
      if (!lost && route.request().postDataJSON()?.action === "deal") {
        lost = true;
        assert.ok((await route.fetch()).ok());
        await route.abort("connectionreset");
      } else {
        await route.continue();
      }
    });
    await deal.click();
    await host.locator(".manual-host-tabs").waitFor();
    assert.equal(lost, true);
    const finishedDeal = await call(hostToken, undefined, code);
    assert.equal(finishedDeal.room.gameNo, 1);
    assert.equal(finishedDeal.room.lastSettings.composition.mayor, 1);
    await host.close();
  }
  console.log("PASS: deck UI at 390/768/1440, VI/EN search, preset preview, warnings, stale roster, persisted draft and lost deal response");
} finally {
  await browser.close();
}
