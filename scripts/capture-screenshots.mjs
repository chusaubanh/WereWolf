import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { api, base, noOverflow } from "../tests/helpers.mjs";

const language = process.env.WEREWOLF_LANGUAGE ?? "en";
assert.ok(["vi", "en"].includes(language), 'WEREWOLF_LANGUAGE must be "vi" or "en"');
const s = (vi, en) => (language === "vi" ? vi : en); // pick the UI string for the chosen language
const output = process.env.WEREWOLF_SCREENSHOTS ?? `screenshots/mobile/${language}`;
assert.ok(["localhost", "127.0.0.1"].includes(new URL(base).hostname), "Use a local fixture server");
const mobile = { width: 390, height: 844 };
await mkdir(output, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });
async function open(values = {}) {
  const page = await browser.newPage({ viewport: mobile, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  page.setDefaultTimeout(12000);
  await page.addInitScript(entries => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, { "masoi:language": language, ...values });
  return page;
}

async function capture(page, filename, fromTop = true) {
  console.log(filename);
  await page.waitForFunction(lang => document.documentElement.lang === lang, language);
  await page.evaluate(async (scroll) => {
    if (scroll) window.scrollTo({ top: 0, behavior: "instant" });
    await document.fonts.ready;
    const visible = [...document.images].filter((image) => {
      const rect = image.getBoundingClientRect();
      return rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight;
    });
    await Promise.all(visible.map((image) => image.decode()));
  }, fromTop);
  assert.ok(await noOverflow(page), filename);
  await page.screenshot({ animations: "disabled", path: join(output, `${filename}.png`) });
}

try {
  const site = await open();
  const tagline = s("Đêm xuống. Đừng tin ai.", "Night falls. Trust no one.");
  for (const [path, waitFor, filename] of [
    ["/", tagline, "01-landing"],
    ["/play", s("Vào phòng", "Join room"), "03-play-entry"],
    ["/features", null, "08-features-roles"],
    ["/how-to-play", null, "09-how-to-play"],
    ["/decks", null, "16-decks"],
    ["/decks/classic", null, "17-deck-detail"],
    ["/roles/witch", null, "18-role-detail"],
    ["/about", null, "19-about"],
  ]) {
    await site.goto(base + path);
    if (waitFor) await site.getByText(waitFor, { exact: true }).first().waitFor();
    else await site.getByRole("heading", { level: 1 }).first().waitFor();
    if (path === "/how-to-play") {
      await site.waitForFunction(() => Object.keys(document.querySelector(".guide-jump select")).some(key => key.startsWith("__react")));
      await site.locator(".guide-jump select").selectOption("1");
      await site.locator(".guide-card").waitFor();
    }
    await capture(site, filename);
  }
  await site.goto(base);
  await site.getByText(tagline, { exact: true }).waitFor();
  await site.getByRole("button", { name: s("Ngày", "Day"), exact: true }).click();
  await site.waitForSelector('.home-hero-day[data-on="true"]');
  await capture(site, "15-home-day");
  await site.goto(base);
  await site.getByText(tagline, { exact: true }).waitFor();
  await site.getByRole("button", { name: s("Tiết lộ thân phận", "Reveal your role"), exact: true }).click();
  await site.locator(".draw-result h3").waitFor();
  await site.locator(".home-draw").scrollIntoViewIfNeeded();
  await capture(site, "20-home-draw", false);
  await site.close();

  const { code, hostToken } = await api("", { action: "create", seatCount: 5 });
  const names = s(["Minh", "Lan", "Hùng", "Mai", "Khoa"], ["Mina", "Theo", "Linh", "Bea", "Kai"]);
  const tokens = names.map(() => crypto.randomUUID());
  for (const [i, name] of names.slice(0, 4).entries()) {
    await api(tokens[i], { action: "seat", code, seat: i + 1, name });
  }
  const candidate = await open({ "masoi:name": names[4], "masoi:device": tokens[4] });
  await candidate.goto(`${base}/p/${code}`);
  await candidate.getByRole("heading", { name: s("Chọn ghế", "Choose a seat") }).waitFor();
  await capture(candidate, "05-player-seat");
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
  const host = await open({ [`masoi:host:${code}`]: hostToken });
  const button = (name) => host.getByRole("button", { name, exact: true });
  await host.goto(`${base}/host/${code}`);
  await host.getByText(s("Đã lưu cấu hình", "Setup saved"), { exact: true }).waitFor();
  await capture(host, "04-host-lobby");
  await button(s("Nhân vật", "Roles")).click();
  await host.locator(".advanced-deck input[type=search]").waitFor();
  await host.locator(".deck-overview").evaluate(el => {
    const hud = document.querySelector(".game-hud").getBoundingClientRect();
    window.scrollBy({ top: el.getBoundingClientRect().top - hud.bottom - 10, behavior: "instant" });
  });
  await capture(host, "21-selection", false);
  await button(s("Xem lại để chia bài", "Review deck")).click();
  await button(s("Chia vai ngẫu nhiên", "Deal roles at random")).waitFor();
  await capture(host, "10-deck-review", false);
  await button(s("Chia vai ngẫu nhiên", "Deal roles at random")).click();
  await host.locator(".gm-console").waitFor();
  await capture(host, "07-host-night-phase");

  const dealt = await hostRead();
  const wolf = Number(Object.keys(dealt.room.roles).find((seat) => dealt.room.roles[seat] === "wolf"));
  const player = await open({ "masoi:name": names[wolf - 1], "masoi:device": tokens[wolf - 1] });
  await player.goto(`${base}/p/${code}`);
  const card = player.getByRole("button", { name: s("Bấm giữ để xem vai", "Press and hold to reveal"), exact: true });
  await card.waitFor();
  await capture(player, "06a-player-role-hidden");
  await card.focus();
  await player.keyboard.down("Space");
  await player.locator(".rolecard[data-face=front] img").waitFor();
  await capture(player, "06b-player-role-revealed", false);
  await player.keyboard.up("Space");

  const night = { gameNo: 1, gameRevision: dealt.gameRevision, draftRevision: dealt.manualDraft.revision };
  await send("manualPreviewNight", night);
  await send("manualPublishNight", night);
  await host.reload();
  await host.getByRole("group", { name: s("Quyết định tại bàn", "Table decision") }).locator(`[data-seat="${wolf}"]`).click();
  await button(s("Xem trước kết quả", "Preview result")).click();
  await host.getByRole("heading", { name: s("Kết quả dự kiến — Chưa công bố", "Preview — Not published") }).waitFor();
  await capture(host, "11-host-day-review", false);
  await button(s("Xác nhận & công bố", "Confirm & publish")).click();
  await button(s("Công bố kết quả & mở toàn bộ bài", "Publish result & reveal all cards")).click();
  await player.reload();
  await player.locator(".epilogue h1").waitFor();
  await capture(player, "14-verdict");
  const tab = (vi, en) => player.getByRole("tab", { name: s(vi, en), exact: true });
  await tab("Lá bài", "Role cards").click();
  await player.getByRole("heading", { name: s("Tất cả lá bài đã được lật", "All role cards revealed") }).waitFor();
  await capture(player, "12-player-recap");
  await player.getByRole("tab", { name: s("Diễn biến", "Story") }).click();
  await capture(player, "13-player-story");
  await tab("Phát lại", "Replay").click();
  const replay = player.locator("[data-chronicle-replay]");
  await replay.getByRole("slider").fill("2");
  await replay.getByRole("region").evaluate(el => el.parentElement.scrollIntoView({block:"start"}));
  await capture(player,"22-replay",false);
  await tab("Kết quả","Result").click();
  await player.getByRole("button",{name:s("Tạo ảnh kỷ niệm","Create a keepsake")}).click();
  const dialog = player.locator("dialog[open]");
  await dialog.locator("img").waitFor();
  await capture(player,"23-studio");
  await dialog.getByRole("button",{name:s("Đội hình","Cast"),exact:true}).click();
  await dialog.locator("img").waitFor();
  await capture(player,"24-cast");
  await dialog.getByRole("button", { name: s("Dấu ấn", "Legend"), exact: true }).click();
  await dialog.locator("img").waitFor();
  await capture(player, "29-legend");
  await player.keyboard.press("Escape");
  await player.getByRole("button",{name:s("Lưu ván chơi","Save game"),exact:true}).click();
  await dialog.getByRole("button",{name:s("Xác nhận lưu","Confirm save")}).click();
  await dialog.waitFor({state:"hidden"});
  await player.goto(base+"/archive");
  await player.locator("[data-archive-entry]").waitFor();
  await capture(player,"25-archive");
  await player.close();
  await host.close();

  const double = await api("", {action:"create",seatCount:7});
  const guests = [...names, "An", "Kim"];
  const devices = guests.map(()=>crypto.randomUUID());
  for (const [i,name] of guests.entries()) await api(devices[i],{action:"seat",code:double.code,seat:i+1,name});
  const master = await open({["masoi:host:"+double.code]:double.hostToken});
  await master.goto(base+"/host/"+double.code);
  const choose = (vi,en) => master.locator(".advanced-deck").getByRole("button",{name:s(vi,en),exact:true}).click();
  await choose("Bộ bài","Decks");
  await choose("Ma Sói Hai Mặt","Double Face");
  await master.getByText(s("Đã lưu cấu hình","Setup saved"),{exact:true}).waitFor();
  await choose("Xem lại để chia bài","Review deck");
  await choose("Chia vai ngẫu nhiên","Deal roles at random");
  await master.getByRole("tab",{name:s("Bàn chơi & Vai","Seats & Roles")}).click();
  await capture(master,"26-double-host");
  const guest = await open({"masoi:device":devices[0],"masoi:name":guests[0]});
  await guest.goto(base+"/p/"+double.code);
  await guest.getByRole("button",{name:s("Lá phe","Faction card"),exact:true}).click();
  await guest.locator(".rolecard").focus();
  await guest.keyboard.down("Space");
  await guest.locator('.rolecard[data-face="front"]').waitFor();
  await capture(guest,"27-double-player",false);
  await guest.keyboard.up("Space");
  const readDouble = () => api(double.hostToken, undefined, double.code);
  const gm = async (action, fields = {}) => api(double.hostToken, {
    action, code: double.code, gameNo: 1, gameRevision: (await readDouble()).gameRevision, ...fields,
  });
  const { game } = await readDouble();
  for (const [seat, hand] of Object.entries(game.doubleFace.hands)) {
    if (!hand.includes("wolf")) continue;
    const result = await gm("manualOverride", {
      override: { kind: "kill", seat: Number(seat), reason: s("Quyết định của bàn", "Table decision") },
    });
    if (result.game.pendingHunter) {
      const { review } = await gm("manualPreviewHunter", { seat: null });
      await gm("manualResolveHunter", { seat: null, reference: review.reference, opId: review.reference });
    }
  }
  await gm("manualPublishFinish", { opId: "finish-double-face" });
  await guest.getByRole("tab", { name: s("Lá bài", "Role cards"), exact: true }).click();
  await guest.locator(".recap-hand img").first().waitFor();
  await capture(guest, "28-double-recap");
  console.log(`Refreshed the ${s("Vietnamese", "English")} screenshots in ${output}`);
} finally {
  await browser.close();
}
