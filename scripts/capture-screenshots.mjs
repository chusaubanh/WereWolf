import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const base = process.env.WEREWOLF_TEST_URL ?? "http://127.0.0.1:3000";
const language = process.env.WEREWOLF_LANGUAGE ?? "en";
assert.ok(["vi", "en"].includes(language), 'WEREWOLF_LANGUAGE must be "vi" or "en"');
const s = (vi, en) => (language === "vi" ? vi : en); // pick the UI string for the chosen language
const output = process.env.WEREWOLF_SCREENSHOTS ?? `screenshots/${language}`;
const desktop = { width: 1440, height: 1000 };
const mobile = { width: 390, height: 844 };
await mkdir(output, { recursive: true });

async function api(token, body, code) {
  const response = await fetch(`${base}/api/room${body ? "" : `?code=${code}&game=1`}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "x-token": token },
    body: body && JSON.stringify(body),
  });
  const data = await response.json();
  assert.ok(response.ok, JSON.stringify(data));
  return data;
}

const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });
async function open(viewport, values = {}) {
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  await page.addInitScript(({ entries, lang }) => {
    localStorage.setItem("masoi:language", lang);
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, { entries: values, lang: language });
  return page;
}

async function capture(page, filename, fromTop = true) {
  await page.evaluate(async (scroll) => {
    if (scroll) window.scrollTo({ top: 0, behavior: "instant" });
    await document.fonts.ready;
    const visible = [...document.images].filter((image) => {
      const rect = image.getBoundingClientRect();
      return rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight;
    });
    await Promise.all(visible.map((image) => image.decode()));
  }, fromTop);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), filename);
  await page.screenshot({ path: join(output, `${filename}.png`) });
}

try {
  const site = await open(desktop);
  const tagline = s("Đêm xuống. Đừng tin ai.", "Night falls. Trust no one.");
  for (const [path, waitFor, filename] of [
    ["/", tagline, "01-landing-desktop"],
    ["/play", s("Vào phòng", "Join room"), "03-play-entry-desktop"],
    ["/features", null, "08-features-roles-desktop"],
    ["/how-to-play", null, "09-how-to-play-desktop"],
    ["/decks", null, "16-decks-desktop"],
    ["/decks/classic", null, "17-deck-detail-desktop"],
    ["/roles/witch", null, "18-role-detail-desktop"],
    ["/about", null, "19-about-desktop"],
  ]) {
    await site.goto(base + path);
    if (waitFor) await site.getByText(waitFor, { exact: true }).first().waitFor();
    else await site.getByRole("heading", { level: 1 }).first().waitFor();
    await capture(site, filename);
  }
  await site.goto(base);
  await site.getByText(tagline, { exact: true }).waitFor();
  await site.getByRole("button", { name: s("Ngày", "Day"), exact: true }).click();
  await site.waitForSelector('.home-hero-day[data-on="true"]');
  await capture(site, "15-home-day-desktop");
  await site.setViewportSize(mobile);
  await site.goto(base);
  await site.getByText(tagline, { exact: true }).waitFor();
  await capture(site, "02-landing-mobile");
  await site.getByRole("button", { name: s("Tiết lộ thân phận", "Reveal your role"), exact: true }).click();
  await site.locator(".draw-result h3").waitFor();
  await site.locator(".home-draw").scrollIntoViewIfNeeded();
  await capture(site, "20-home-mobile-draw", false);
  await site.close();

  const { code, hostToken } = await api("", { action: "create", seatCount: 5 });
  const names = s(["Minh", "Lan", "Hùng", "Mai", "Khoa"], ["Mina", "Theo", "Linh", "Bea", "Kai"]);
  const tokens = names.map(() => crypto.randomUUID());
  for (const [i, name] of names.slice(0, 4).entries()) {
    await api(tokens[i], { action: "seat", code, seat: i + 1, name });
  }
  const candidate = await open(mobile, { "masoi:name": names[4], "masoi:device": tokens[4] });
  await candidate.goto(`${base}/p/${code}`);
  await candidate.getByRole("heading", { name: s("Chọn ghế", "Choose a seat") }).waitFor();
  await capture(candidate, "05-player-seat-mobile");
  await candidate.locator(".seat-grid button").nth(4).click();
  await candidate.getByRole("heading", { name: s("Sảnh chờ chia bài", "Waiting for the deal"), exact: true }).waitFor();
  await candidate.close();

  const hostRead = () => api(hostToken, undefined, code);
  const send = (action, fields = {}) => api(hostToken, { action, code, ...fields });
  const { room } = await hostRead();
  await send("updateDeck", {
    gameNo: 0, deckRevision: room.lobbyDeck.deckRevision,
    config: { mode: "manual", discussionMinutes: 3, composition: { wolf: 1, seer: 1, guard: 1, villager: 2 } },
  });
  const host = await open(desktop, { [`masoi:host:${code}`]: hostToken });
  const button = (name) => host.getByRole("button", { name, exact: true });
  await host.goto(`${base}/host/${code}`);
  await host.getByText(s("Đã lưu cấu hình", "Setup saved"), { exact: true }).waitFor();
  await capture(host, "04-host-lobby-desktop");
  await button(s("Xem lại để chia bài", "Review deck")).click();
  await button(s("Chia vai ngẫu nhiên", "Deal roles at random")).waitFor();
  await capture(host, "10-deck-review-desktop");
  await button(s("Chia vai ngẫu nhiên", "Deal roles at random")).click();
  await host.getByRole("heading", { name: s("Đêm 1", "Night 1"), exact: true }).waitFor();
  await capture(host, "07-host-night-phase-desktop");

  const dealt = await hostRead();
  const wolf = Number(Object.keys(dealt.room.roles).find((seat) => dealt.room.roles[seat] === "wolf"));
  const player = await open(mobile, { "masoi:name": names[wolf - 1], "masoi:device": tokens[wolf - 1] });
  await player.goto(`${base}/p/${code}`);
  const card = player.getByRole("button", { name: s("Bấm giữ để xem vai", "Press and hold to reveal"), exact: true });
  await card.waitFor();
  await capture(player, "06a-player-role-hidden-mobile");
  await card.focus();
  await player.keyboard.down("Space");
  await player.locator(".rolecard[data-face=front] img").waitFor();
  await capture(player, "06b-player-role-revealed-mobile", false);
  await player.keyboard.up("Space");

  const night = { gameNo: 1, gameRevision: dealt.gameRevision, draftRevision: dealt.manualDraft.revision };
  await send("manualPreviewNight", night);
  await send("manualPublishNight", night);
  await host.reload();
  await host.getByRole("group", { name: s("Quyết định tại bàn", "Table decision") }).locator(`[data-seat="${wolf}"]`).click();
  await button(s("Xem trước kết quả", "Preview result")).click();
  await host.getByRole("heading", { name: s("Kết quả dự kiến — Chưa công bố", "Preview — Not published") }).waitFor();
  await capture(host, "11-host-day-review-desktop");
  await button(s("Xác nhận & công bố", "Confirm & publish")).click();
  await button(s("Công bố kết quả & mở toàn bộ bài", "Publish result & reveal all cards")).click();
  await player.reload();
  await player.getByRole("heading", { name: s("Tất cả lá bài đã được lật", "All role cards revealed") }).waitFor();
  await capture(player, "12-player-recap-mobile");
  await player.getByRole("tab", { name: s("Diễn biến", "Story") }).click();
  await capture(player, "13-player-story-mobile");
  console.log(`Refreshed the ${s("Vietnamese", "English")} screenshots in ${output}`);
} finally {
  await browser.close();
}
