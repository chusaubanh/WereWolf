import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { api as call, base, noOverflow, prepareDeck } from "./helpers.mjs";

const output = process.env.WEREWOLF_DAY_SCREENSHOTS;
const endOutput = process.env.WEREWOLF_END_SCREENSHOTS;
for (const directory of [output, endOutput]) if (directory) await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });

try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
    const en = viewport.width === 768;
    const pick = (vi, english) => en ? english : vi;
    const { code, hostToken } = await call("", { action: "create", seatCount: 5 });
    const tokens = Array.from({ length: 5 }, () => crypto.randomUUID());
    const gm = (action, fields = {}) => call(hostToken, { code, action, gameNo: 1, gameRevision: 0, ...fields });
    const longName = "Người chơi tên dài 12345";
    const playerName = (seat) => seat === 1 ? longName : `Player ${seat}`;
    await Promise.all(tokens.map((token, i) => call(token, { action: "seat", code, seat: i + 1, name: playerName(i + 1) })));
    const deck = await prepareDeck(gm, (await call(hostToken, undefined, code)).room, { wolf: 1, villager: 4 });
    await gm("deal", deck);
    const data = await call(hostToken, undefined, code);
    const wolf = Number(Object.keys(data.room.roles).find((seat) => data.room.roles[seat] === "wolf"));
    const other = wolf === 1 ? 2 : 1;
    const draftRevision = data.manualDraft.revision;
    await gm("manualPreviewNight", { draftRevision });
    await gm("manualPublishNight", { draftRevision });

    const hostContext = await browser.newContext({ viewport, reducedMotion: "reduce" });
    const playerContext = await browser.newContext({ viewport, reducedMotion: "reduce" });
    await hostContext.addInitScript(({ code, hostToken, en }) => {
      localStorage.setItem(`masoi:host:${code}`, hostToken);
      localStorage.setItem("masoi:language", en ? "en" : "vi");
    }, { code, hostToken, en });
    await playerContext.addInitScript(({ token, en, name }) => {
      localStorage.setItem("masoi:device", token);
      localStorage.setItem("masoi:name", name);
      localStorage.setItem("masoi:language", en ? "en" : "vi");
    }, { token: tokens[wolf - 1], en, name: playerName(wolf) });
    const host = await hostContext.newPage();
    const player = await playerContext.newPage();
    const button = (name) => host.getByRole("button", { name, exact: true });
    const text = (page, name) => page.getByText(name, { exact: true }).first();
    const snap = async (page, name, directory = output) => {
      assert.ok(await noOverflow(page), `Overflow: ${name} at ${viewport.width}px`);
      if (directory) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await page.screenshot({ fullPage: true, path: join(directory, `${viewport.width}-${name}.png`) });
      }
    };
    await Promise.all([host.goto(`${base}/host/${code}`), player.goto(`${base}/p/${code}`)]);
    const tally = button(pick("Đếm phiếu", "Vote count"));
    await tally.waitFor();
    assert.equal(await host.locator(".manual-host-tabs [role=tabpanel]:visible").count(), 1);
    await text(player, pick("Còn sống", "Alive")).waitFor();
    assert.equal(await player.getByRole("spinbutton").count(), 0);
    await snap(host, "host-direct");
    await snap(player, "player-before");
    await tally.focus();
    await host.keyboard.press("Space");
    assert.equal(await tally.getAttribute("aria-pressed"), "true");
    const count = (n) => host.getByRole("spinbutton", { name: `${pick("Số phiếu", "Vote count")} · ${n} (${playerName(n)})`, exact: true });
    await count(wolf).fill("2");
    await count(other).fill("2");
    await button(pick("Lưu bản nháp", "Save draft")).click();
    await text(host, pick("Có bản nháp đã lưu", "Draft saved")).waitFor();
    await host.reload();
    await count(wolf).waitFor();
    assert.equal(await count(wolf).inputValue(), "2");
    await snap(host, "host-tally");
    const done = host.getByRole("checkbox", { name: pick("Đã đếm xong tại bàn", "The table has finished counting") });
    const preview = button(pick("Xem trước kết quả", "Preview result"));
    await done.check();
    await host.getByRole("status").filter({ hasText: en ? "are tied" : "Hòa phiếu" }).waitFor();
    assert.equal(await preview.isDisabled(), true);
    await snap(host, "host-tie");
    await count(other).fill("1");
    await done.check();
    await preview.click();
    await host.getByRole("heading", { name: pick("Kết quả dự kiến — Chưa công bố", "Preview — Not published") }).waitFor();
    const result = pick("Phe Dân làng thắng!", "The village team wins!");
    await host.getByText(pick("Dự kiến thắng", "Expected winner") + ": " + result, { exact: true }).waitFor();
    await snap(host, "host-review");
    assert.equal(await text(player, pick("Đã tử vong", "Eliminated")).count(), 0);

    // The server commits but the browser loses the response. A retry must not duplicate the result.
    const lost = new Set();
    let committedFinish;
    await host.route("**/api/room", async (route) => {
      const action = route.request().postDataJSON()?.action;
      if (["manualPublishDay", "manualPublishFinish", "rematch"].includes(action) && !lost.has(action)) {
        lost.add(action);
        const committed = await route.fetch();
        assert.ok(committed.ok());
        if (action === "manualPublishFinish") committedFinish = (await committed.json()).finished;
        await route.abort("connectionreset");
      } else {
        await route.continue();
      }
    });
    await button(pick("Xác nhận & công bố", "Confirm & publish")).click();
    const finish = button(pick("Công bố kết quả & mở toàn bộ bài", "Publish result & reveal all cards"));
    await finish.waitFor();
    assert.ok(lost.has("manualPublishDay"));
    if (viewport.width !== 390) await player.reload();
    await text(player, pick("Đã tử vong", "Eliminated")).waitFor();
    assert.equal(await player.locator(".epilogue").count(), 0);
    assert.equal(await player.getByText(/Bị treo cổ|Hanged|Lynched/).count(), 0);
    await snap(host, "host-published");
    await snap(player, "player-after");
    if (endOutput) await snap(host, "host-finish-review", endOutput);
    await playerContext.setOffline(true);
    await finish.click();
    const rematch = button(pick("Chơi ván mới", "Play another game"));
    await rematch.waitFor();
    assert.ok(lost.has("manualPublishFinish"));
    assert.equal(committedFinish?.publication, "published");
    assert.equal(await player.locator(".epilogue").count(), 0);
    await button(pick("Trình chiếu", "Present")).click();
    const presentation = host.getByRole("dialog", { name: pick("Trình chiếu hồi kết", "Present the epilogue") });
    assert.equal(await presentation.getByRole("button", { name: pick("Chơi ván mới", "Play another game"), exact: true }).count(), 0);
    assert.ok(!(await presentation.textContent()).includes(longName));
    await presentation.getByRole("button", { name: pick("Thoát trình chiếu", "Exit presentation") }).click();
    await playerContext.setOffline(false);
    await player.reload();
    await player.getByRole("tab", { name: pick("Lá bài", "Role cards"), exact: true }).click();
    await player.getByRole("heading", { name: pick("Tất cả lá bài đã được lật", "All role cards revealed"), exact: true }).waitFor();
    const published = await call(tokens[wolf - 1], undefined, code);
    assert.deepEqual(published.finished, committedFinish);
    assert.ok(await player.evaluate((gameId) => ![localStorage, sessionStorage].some((storage) =>
      Object.values(storage).some((value) => value.includes(gameId))), committedFinish.gameId), "player storage does not retain Chronicle");
    assert.equal(await player.locator("[data-epilogue-seat]").count(), 5);
    await player.locator("[data-epilogue-seat='1']").getByText(`${pick("Ghế", "Seat")} 1 · ${longName}`, { exact: true }).waitFor();
    assert.ok(await noOverflow(player), "long published names fit on the recap");
    assert.equal(await player.getByRole("button", { name: pick("Chơi ván mới", "Play another game"), exact: true }).count(), 0);
    if (endOutput) {
      await snap(host, "host-winner", endOutput);
      await snap(player, "player-cards", endOutput);
    }
    const story = player.getByRole("tab", { name: pick("Diễn biến", "Story"), exact: true });
    await story.focus();
    await player.keyboard.press("Space");
    await player.getByRole("heading", { name: pick("Câu chuyện của ván đấu", "The story of this game"), exact: true }).waitFor();
    const victory = player.locator("[data-epilogue-story] li").filter({ hasText: result });
    await victory.waitFor();
    assert.ok((await victory.innerText()).trim().startsWith(result));
    await player.locator("[data-epilogue-story] li").filter({ hasText: pick("Cả bàn chọn treo", "The table chose to execute") }).waitFor();
    if (viewport.width === 390) {
      const unknownFact = async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        if (json.finished) {
          json.finished.coverage = "complete";
          json.finished.events.splice(1, 0, { id: "synthetic-future", phase: { kind: "night", n: 1 }, fact: { kind: "future" } });
        }
        await route.fulfill({ response, json });
      };
      await player.route("**/api/room?*", unknownFact);
      await player.reload();
      await player.getByText("Không thể đọc kết quả ván này.", { exact: true }).waitFor();
      assert.equal(await player.locator("[data-epilogue-story]").count(), 0);
      await player.unrouteAll({ behavior: "wait" });
      await player.reload();
      await story.waitFor();
    }
    if (endOutput) await snap(player, "player-story", endOutput);
    host.once("dialog", (dialog) => dialog.accept());
    await rematch.click();
    await host.getByRole("heading", { name: pick("Sảnh chờ", "Lobby"), exact: true }).waitFor();
    assert.ok(lost.has("rematch"));
    assert.equal(await host.locator(".epilogue").count(), 0);
    await player.getByRole("button", { name: pick("Về ván hiện tại", "Return to the current game") }).click();
    await player.getByRole("heading", { name: pick("Sảnh chờ chia bài", "Waiting for the deal"), exact: true }).waitFor();
    await player.reload();
    await player.getByRole("heading", { name: pick("Sảnh chờ chia bài", "Waiting for the deal"), exact: true }).waitFor();
    await player.getByRole("button", { name: pick("Rời ghế", "Leave seat"), exact: true }).waitFor();
    assert.equal(await player.locator(".epilogue").count(), 0);
    if (endOutput) {
      await snap(host, "host-rematch", endOutput);
      await snap(player, "player-rematch", endOutput);
    }
    await Promise.all([hostContext.close(), playerContext.close()]);
  }
  console.log("PASS: vote and recap at 390/768/1440, VI/EN, keyboard, post-game reconnect, and lost-response recovery at publish and rematch");
} finally {
  await browser.close();
}
