import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { chromium } from "playwright";
import { base, noOverflow } from "./helpers.mjs";
import { makeBackup } from "../lib/archive/contract.ts";
import { setup } from "./chronicle-lifecycle.mjs";

const snapshots = JSON.parse(readFileSync("Spec/fixtures/chronicle-v1-handoff.json", "utf8"));
const now = 1_797_300_000_000;
const directory = process.env.WEREWOLF_ARCHIVE_SHOTS;
if (directory) mkdirSync(directory, { recursive: true });
const shot = (page, name) => directory && page.screenshot({ path: directory + "/" + name + ".png", fullPage: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
await context.addInitScript(() => { localStorage.setItem("masoi:language", "en"); localStorage.setItem("masoi:name", "Local tester"); });
let roomReads = 0;
const room = (snapshot) => ({
  as: "player", status: "dealt", seatCount: snapshot.roster.length, gameNo: snapshot.gameNo,
  seats: {}, mySeat: 1, myName: "Local tester", finished: snapshot,
  publicState: { gameNo: snapshot.gameNo, publicRevision: snapshot.publicRevision, phase: { kind: "day", n: 1 },
    deadSeats: [], status: "finished", announcement: { kind: "win", winner: snapshot.winner.label } },
});
await context.route("**/api/room*", (route) => { roomReads++; return route.fulfill({ json: room(snapshots.longNames) }); });
const page = await context.newPage();
const archive = base + "/archive";
const card = (surface) => surface.locator("[data-archive-entry]");
const entry = (snapshot, title = null) => ({ title, favorite: false, nameMode: "keep-names", snapshot });
const modal = (surface, name) => surface.getByRole("dialog", { name, exact: true });
const privacy = /Removing names only removes roster display names/;
async function options(gameCard, action) {
  await gameCard.locator('summary[aria-label="Saved game options"]').click();
  await gameCard.getByRole("button", { name: action, exact: true }).click();
}
async function downloadBackup(surface, dialog, label = "Confirm") {
  const event = surface.waitForEvent("download");
  await dialog.getByRole("button", { name: label, exact: true }).click();
  const download = await event;
  const text = readFileSync(await download.path(), "utf8");
  await dialog.waitFor({ state: "hidden" });
  return text;
}

const openFile = (surface, text) => surface.locator('input[type="file"]').setInputFiles({ name: "fixture.json", mimeType: "application/json", buffer: Buffer.from(text) });
async function preview(surface, text) {
  await openFile(surface, text);
  const dialog = modal(surface, "Preview import");
  await dialog.waitFor();
  return dialog;
}
async function importAll(surface, text, count) {
  const dialog = await preview(surface, text);
  await dialog.getByText(new RegExp("Ready to import: " + count + "\\b")).waitFor();
  await dialog.getByRole("button", { name: "Import selected games" }).click();
  await dialog.waitFor({ state: "hidden" });
}
async function deleteAll(surface) {
  await surface.getByRole("button", { name: "Delete all saved games" }).click();
  const dialog = modal(surface, "Delete all saved games");
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await surface.getByText("Your library is empty").waitFor();
}
async function database(surface, operation, id) {
  return surface.evaluate(async ({ operation, id }) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("werewolf-archive");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const mode = operation === "corrupt" ? "readwrite" : "readonly";
      const tx = db.transaction(["entries", "snapshots"], mode);
      const r = (request) => new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const done = new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = reject; });
      const store = tx.objectStore("snapshots");
      const entries = tx.objectStore("entries");
      let value;
      if (operation === "counts") value = await Promise.all([r(entries.count()), r(store.count())]);
      else if (operation === "read") value = await r(store.get(id));
      else if (operation === "metadata") value = await r(entries.get(id));
      else if (operation === "corrupt") await r(store.put({ publication: "preview" }, id));
      await done;
      return value;
    } finally { db.close(); }
  }, { operation, id });
}
try {
  const game = await setup({ wolf: 1, villager: 4 }, "Archive fixture");
  await game.dawn();
  await game.vote(game.seat("wolf"));
  const hostContext = await browser.newContext();
  const playerContext = await browser.newContext();
  await hostContext.addInitScript(({ code, token }) => {
    localStorage.setItem("masoi:host:" + code, token);
    localStorage.setItem("masoi:language", "en");
  }, { code: game.code, token: game.hostToken });
  await playerContext.addInitScript((token) => {
    localStorage.setItem("masoi:device", token);
    localStorage.setItem("masoi:name", "Archive fixture 1");
    localStorage.setItem("masoi:language", "en");
  }, game.players[0]);
  const host = await hostContext.newPage();
  const player = await playerContext.newPage();
  await Promise.all([host.goto(base + "/host/" + game.code), player.goto(base + "/p/" + game.code)]);
  await host.getByText("Review the end of the game", { exact: true }).first().waitFor();
  assert.equal(await host.getByRole("button", { name: "Save game", exact: true }).count(), 0);
  assert.equal(await player.getByRole("button", { name: "Save game", exact: true }).count(), 0);
  const published = await game.finish();
  const saveOpen = (surface) => surface.getByRole("button", { name: "Save game", exact: true }).click();
  const confirmSave = async (surface, keepNames = false) => {
    const dialog = modal(surface, "Save game");
    if (keepNames) await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Confirm save" }).click();
    const saved = surface.getByRole("link", { name: "Saved on this device" });
    await saved.waitFor();
    const id = new URL(await saved.getAttribute("href"), base).searchParams.get("game");
    return database(surface, "read", id);
  };
  await host.bringToFront();
  await saveOpen(host);
  assert.deepEqual(await confirmSave(host, true), published);
  const savedAnchor = await host.getByRole("link", { name: "Saved on this device", exact: true }).elementHandle();
  const refetch = host.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/room" && url.searchParams.get("code") === game.code && response.request().method() === "GET";
  });
  await host.evaluate(() => window.dispatchEvent(new Event("online")));
  await (await refetch).finished();
  await host.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  assert.equal(await savedAnchor.evaluate((anchor) => anchor.isConnected), true, "same publication stays saved through host refresh");
  await saveOpen(player);
  const { gameRevision } = await game.read();
  await game.send("rematch", { gameRevision, opId: crypto.randomUUID() });
  await player.getByText(/The room has moved on/).waitFor();
  const old = await confirmSave(player);
  assert.equal(old.gameId, published.gameId);
  assert.ok(old.roster.every((seat) => seat.displayName === ""));
  assert.deepEqual(old.events, published.events);
  await Promise.all([hostContext.close(), playerContext.close()]);

  await page.goto(archive);
  await page.getByText("Your library is empty").waitFor();
  await shot(page, "archive-empty-mobile");
  await page.goto(base + "/p/ABCD");
  await page.getByRole("button", { name: "Save game", exact: true }).click();
  let dialog = modal(page, "Save game");
  assert.equal(await dialog.getByRole("checkbox").isChecked(), false);
  await dialog.getByText(privacy).waitFor();
  await shot(page, "archive-save-mobile");
  await dialog.getByRole("button", { name: "Confirm save" }).click();
  const saved = page.getByRole("link", { name: "Saved on this device" });
  await saved.waitFor();
  const savedPath = await saved.getAttribute("href");
  const id = new URL(savedPath, base).searchParams.get("game");
  await saved.click();
  await page.getByRole("button", { name: "Back to library", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Save game", exact: true }).count(), 0);
  assert.equal(await page.getByRole("tab", { name: "New game", exact: true }).count(), 0);
  const reads = roomReads;
  await page.getByRole("tab", { name: "Replay", exact: true }).click();
  await page.getByRole("heading", { name: "The Table of Truth" }).waitFor();
  if (directory) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await shot(page, "archive-viewer-desktop");
    await page.setViewportSize({ width: 390, height: 844 });
  }
  assert.equal(roomReads, reads);
  assert.ok((await database(page, "read", id)).roster.every((player) => player.displayName === ""));
  await page.getByRole("button", { name: "Back to library" }).click();
  await card(page).waitFor();
  await page.reload();
  await card(page).waitFor();

  const more = card(page).locator('summary[aria-label="Saved game options"]');
  await more.focus();
  await page.keyboard.press("Enter");
  await card(page).getByRole("button", { name: "Rename" }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await more.evaluate((element) => document.activeElement === element), true);
  await options(card(page), "Rename");
  dialog = modal(page, "Rename");
  await dialog.getByRole("textbox").fill("<img src=x onerror=alert(1)> Đêm dài");
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await card(page).getByRole("heading", { name: "<img src=x onerror=alert(1)> Đêm dài" }).waitFor();
  assert.equal(await card(page).locator("img").count(), 0);
  await card(page).getByRole("button", { name: "Favorite" }).click();
  await card(page).getByRole("button", { name: "Favorite", pressed: true }).waitFor();
  const favorites = page.getByRole("checkbox", { name: "Favorites only", exact: true });
  await favorites.check();
  await card(page).waitFor();
  await favorites.uncheck();
  await page.getByRole("searchbox").fill("dem dai");
  await card(page).waitFor();
  await page.getByRole("searchbox").fill("no match");
  await page.getByText("No matching games").waitFor();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await card(page).waitFor();

  await page.getByRole("button", { name: "Export backup", exact: true }).click();
  dialog = modal(page, "Export backup");
  await dialog.getByText(privacy).waitFor();
  const backupText = await downloadBackup(page, dialog);
  const exported = JSON.parse(backupText);
  assert.equal(exported.entries[0].title, null);
  assert.equal(exported.entries[0].favorite, true);
  assert.ok(exported.entries[0].snapshot.roster.every((player) => !player.displayName));
  assert.ok(!/hostToken|recoveryCode|credential|source|savedAt/.test(backupText));
  await dialog.waitFor({ state: "hidden" });

  const conflict = { ...snapshots.longNames, publicRevision: snapshots.longNames.publicRevision + 1 };
  const mixed = makeBackup([entry(snapshots.longNames), entry(conflict), entry(snapshots.legacy), entry(snapshots.doubleFace)], now);
  dialog = await preview(page, mixed);
  await dialog.locator("[data-import-counts]").getByText(/Ready to import: 1.*Duplicates: 1.*Conflicts: 1.*Invalid: 1/).waitFor();
  await dialog.getByText(privacy).waitFor();
  await shot(page, "archive-import-preview-mobile");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  assert.deepEqual(await database(page, "counts"), [1, 1]);

  const other = await context.newPage();
  await other.goto(archive);
  await card(other).waitFor();
  const file = makeBackup([entry(snapshots.doubleFace)], now);
  const one = await preview(page, file);
  const two = await preview(other, file);
  await Promise.all([one.getByText(/Ready to import: 1/).waitFor(), two.getByText(/Ready to import: 1/).waitFor()]);
  await Promise.all([one.getByRole("button", { name: "Import selected games" }).click(), two.getByRole("button", { name: "Import selected games" }).click()]);
  await Promise.all([one.waitFor({ state: "hidden" }), two.waitFor({ state: "hidden" })]);
  assert.deepEqual(await database(page, "counts"), [2, 2]);

  const unverified = card(page).filter({ hasText: "Unverified" });
  await unverified.getByRole("button", { name: "Replay", exact: true }).click();
  await page.getByRole("heading", { name: "The Table of Truth" }).waitFor();
  await page.getByText("Imported from a file · Unverified", { exact: true }).last().waitFor();
  await page.getByRole("button", { name: "Present", exact: true }).click();
  const shared = modal(page, "Present the epilogue");
  await shared.getByText("Imported from a file · Unverified", { exact: true }).waitFor();
  await shared.getByText("Presentation privacy", { exact: true }).click();
  await shared.getByText(privacy).waitFor();
  await shared.getByText("Presentation privacy", { exact: true }).click();
  assert.equal(await shared.getByRole("button", { name: "Save game", exact: true }).count(), 0);
  assert.equal(await shared.getByRole("button", { name: "Show player names", exact: true }).count(), 1);
  await shared.getByRole("button", { name: "Exit presentation", exact: true }).click();
  await context.setOffline(true);
  // The loaded route and its chunks may already render while transport is offline.
  await page.getByRole("button", { name: "Next event", exact: true }).click();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Back to library", exact: true }).click();
  await card(page).first().waitFor();

  const replace = await preview(page, makeBackup([entry(snapshots.wolf)], now));
  await replace.getByText(/Ready to import: 1/).waitFor();
  await deleteAll(other);
  await replace.getByRole("button", { name: "Import selected games" }).click();
  await replace.getByRole("alert").getByText("The library changed. Reload or preview the import again.").waitFor();
  await replace.getByRole("button", { name: "Cancel" }).click();
  assert.deepEqual(await database(page, "counts"), [0, 0]);

  const all = Object.entries(snapshots).filter(([key]) => key !== "legacy").map(([, snapshot]) => entry(snapshot));
  await importAll(page, makeBackup(all, now), 10);
  await card(page).last().waitFor();
  assert.deepEqual(await database(page, "counts"), [10, 10]);
  await page.setViewportSize({ width: 1366, height: 768 });
  await shot(page, "polish-after-desktop");
  assert.ok(await noOverflow(page));
  await page.setViewportSize({ width: 360, height: 640 });
  const zoom = await page.addStyleTag({ content: "html { font-size: 200%; }" });
  assert.ok(await noOverflow(page), JSON.stringify(await page.evaluate(() => Array.from(document.querySelectorAll("main *"))
    .filter((el) => el.getBoundingClientRect().right > innerWidth)
    .slice(0, 8).map((el) => [el.tagName, el.textContent?.slice(0, 50)]))));
  await zoom.evaluate((tag) => tag.remove());
  await page.getByRole("button", { name: "Tiếng Việt", exact: true }).click();
  await page.getByRole("heading", { name: "Biên niên sử bị lãng quên", exact: true }).waitFor();
  await page.getByRole("status").getByText(/Đã nhập: 10/).waitFor();
  await shot(page, "polish-after-mobile");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await card(page).first().waitFor();

  await card(page).first().getByRole("button", { name: "Favorite" }).click();
  await card(page).first().getByRole("button", { name: "Favorite", pressed: true }).waitFor();
  await favorites.check();
  assert.equal(await card(page).count(), 1);
  await favorites.uncheck();
  assert.equal(await card(page).count(), 10);

  const damaged = await card(page).first().getAttribute("data-archive-entry");
  await database(page, "corrupt", damaged);
  await card(page).first().getByRole("button", { name: "Open epilogue" }).click();
  await page.getByRole("alert").getByText("The saved game is damaged. You can delete it from the library.").waitFor();
  await page.getByRole("button", { name: "Back to library", exact: true }).click();
  await card(page).first().waitFor();
  const damagedCard = page.locator('[data-archive-entry="' + damaged + '"]');
  await options(damagedCard, "Export this game");
  dialog = modal(page, "Export backup");
  await dialog.getByRole("status").getByText(/Damaged: 1.*Ready to export: 0/).waitFor();
  assert.equal(await dialog.getByRole("button", { name: "Export valid games" }).isDisabled(), true);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Export backup", exact: true }).click();
  dialog = modal(page, "Export backup");
  await dialog.getByRole("status").getByText(/Damaged: 1.*Ready to export: 9/).waitFor();
  await shot(page, "polish-mixed-backup-mobile");
  const recovered = JSON.parse(await downloadBackup(page, dialog, "Export valid games"));
  assert.equal(recovered.entries.length, 9);
  assert.ok(recovered.entries.every(({ snapshot }) => snapshot.publication === "published"));
  assert.deepEqual(await database(page, "counts"), [10, 10]);
  assert.deepEqual(await database(page, "read", damaged), { publication: "preview" });
  await options(damagedCard, "Delete saved game");
  dialog = modal(page, "Delete saved game");
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(await database(page, "counts"), [9, 9]);
  await deleteAll(page);

  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === "snapshots") throw new DOMException("Synthetic quota", "QuotaExceededError");
      return add.apply(this, args);
    };
  });
  dialog = await preview(page, makeBackup([entry(snapshots.wolf)], now));
  await dialog.getByText(/Ready to import: 1/).waitFor();
  await dialog.getByRole("button", { name: "Import selected games" }).click();
  await dialog.getByRole("alert").getByText(/Device storage is full/).waitFor();
  await shot(page, "archive-quota-mobile");
  assert.deepEqual(await database(page, "counts"), [0, 0]);
  await page.reload();
  await page.getByText("Your library is empty").waitFor();

  const bulk = Array.from({ length: 200 }, (_, i) => {
    const copy = structuredClone(snapshots.longNames);
    copy.gameId = "a0000000-0000-4000-8000-" + i.toString(16).padStart(12, "0");
    if (i === 199) {
      copy.events = [copy.events[0], ...Array.from({ length: 9998 }, (_, n) => ({
        phase: { kind: "night", n: 1 + Math.floor(n * 30 / 9998) }, fact: { kind: "morning", deaths: 0 },
      })), copy.events.at(-1)];
    }
    copy.events = copy.events.map((event, n) => ({ ...event, sequence: n + 1, id: copy.gameId + ":" + (n + 1) }));
    return entry(copy, i === 199 ? "Stress 30 nights" : null);
  });
  const start = performance.now();
  await importAll(page, makeBackup(bulk, now), 200);
  const bulkMs = performance.now() - start;
  assert.deepEqual(await database(page, "counts"), [200, 200]);
  await page.getByRole("searchbox").fill("Stress 30 nights");
  const stress = card(page).filter({ hasText: "Stress 30 nights" });
  await stress.getByRole("heading").waitFor();
  const openStart = performance.now();
  await stress.getByRole("button", { name: "Replay", exact: true }).click();
  await page.getByRole("heading", { name: "The Table of Truth" }).waitFor();
  const openMs = performance.now() - openStart;
  assert.equal(await page.getByRole("slider").getAttribute("max"), "10000");
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      const request = open.apply(this, args);
      if (args[0] === "werewolf-archive") request.addEventListener("success", () => performance.mark("archive-db-open"));
      return request;
    };
  });
  const times = [];
  for (let run = 0; run < 5; run++) {
    await page.goto(archive);
    await card(page).first().waitFor();
    assert.equal(await card(page).count(), 20);
    times.push(await page.evaluate(() => Math.round(performance.now() - performance.getEntriesByName("archive-db-open")[0].startTime)));
  }
  console.log(JSON.stringify({ archiveGames: 200, largestEvents: 10000, bulkMs: Math.round(bulkMs), openMs: Math.round(openMs), listMs: times }));

  const isolated = await browser.newContext();
  await isolated.addInitScript(() => {
    localStorage.setItem("masoi:language", "en");
    localStorage.setItem("masoi:name", "Archive consistency fixture");
  });
  await isolated.route("**/api/room*", (route) => route.fulfill({
    json: room(new URL(route.request().url()).searchParams.get("code") === "EFGH" ? snapshots.wolf : snapshots.longNames),
  }));
  const live = await isolated.newPage();
  const manager = await isolated.newPage();
  await live.goto(base + "/p/ABCD");
  await saveOpen(live);
  await manager.goto(archive);
  dialog = await preview(manager, makeBackup([entry(snapshots.longNames, "Original imported title")], now));
  await dialog.getByText(/Ready to import: 1/).waitFor();
  await dialog.getByRole("checkbox", { name: "Keep player names" }).check();
  await dialog.getByRole("button", { name: "Import selected games" }).click();
  await dialog.waitFor({ state: "hidden" });
  const importedId = await card(manager).getAttribute("data-archive-entry");
  const existingMetadata = await database(manager, "metadata", importedId);
  const duplicate = await confirmSave(live);
  assert.deepEqual(duplicate, snapshots.longNames);
  assert.equal(existingMetadata.source, "imported-unverified");
  assert.equal(existingMetadata.nameMode, "keep-names");
  assert.deepEqual(await database(manager, "metadata", importedId), existingMetadata);
  assert.deepEqual(await database(manager, "counts"), [1, 1]);
  const archived = await isolated.newPage();
  await archived.goto(archive + "?game=" + importedId);
  await archived.getByRole("button", { name: "Back to library", exact: true }).waitFor();
  await options(card(manager), "Delete saved game");
  dialog = modal(manager, "Delete saved game");
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  await live.getByRole("button", { name: "Save game", exact: true }).waitFor();
  assert.equal(await live.getByRole("link", { name: "Saved on this device" }).count(), 0);
  await archived.getByRole("status").getByText("This game was deleted in another tab.", { exact: true }).waitFor();
  assert.equal(new URL(archived.url()).search, "");
  await archived.close();
  assert.deepEqual(await database(manager, "counts"), [0, 0]);
  await saveOpen(live);
  const redacted = await confirmSave(live);
  assert.ok(redacted.roster.every(({ displayName }) => !displayName));
  dialog = await preview(manager, makeBackup([entry(snapshots.longNames)], now));
  await dialog.getByText(/Duplicates: 1/).waitFor();
  assert.ok(await dialog.getByRole("button", { name: "Import selected games" }).isDisabled());
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await live.goto(base + "/p/EFGH");
  await live.getByRole("button", { name: "Save game", exact: true }).waitFor();
  assert.equal(await live.getByRole("link", { name: "Saved on this device" }).count(), 0);

  const oldWriter = await isolated.newPage();
  await oldWriter.goto(base + "/icon.svg");
  await oldWriter.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open("werewolf-archive", 1);
    request.onsuccess = () => { window.archiveOldWriter = request.result; resolve(); };
    request.onerror = () => reject(request.error);
  }));
  const upgrade = await isolated.newPage();
  await upgrade.goto(base + "/icon.svg");
  await upgrade.evaluate(() => {
    const request = indexedDB.open("werewolf-archive", 2);
    request.onblocked = () => { window.archiveUpgradeBlocked = true; };
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(["entries", "snapshots"]);
      const entries = tx.objectStore("entries").count();
      const snapshots = tx.objectStore("snapshots").count();
      tx.oncomplete = () => { window.archiveUpgradeCounts = [entries.result, snapshots.result]; db.close(); };
    };
  });
  await upgrade.waitForFunction(() => window.archiveUpgradeBlocked === true);
  await oldWriter.evaluate(() => window.archiveOldWriter.close());
  await upgrade.waitForFunction(() => !!window.archiveUpgradeCounts);
  assert.deepEqual(await upgrade.evaluate(() => window.archiveUpgradeCounts), [1, 1]);
  await manager.reload();
  await manager.getByRole("alert").getByText(/Update WereWolf/).waitFor();
  await isolated.close();
  const privateSession = await browser.newContext();
  const privatePage = await privateSession.newPage();
  await privateSession.addInitScript(() => localStorage.setItem("masoi:language", "en"));
  await privatePage.goto(archive);
  await privatePage.getByText("Your library is empty").waitFor();
  await privateSession.close();

  for (const newer of [true, false]) {
    const unavailable = await browser.newContext();
    await unavailable.addInitScript((newer) => {
      localStorage.setItem("masoi:language", "en");
      if (newer) indexedDB.open("werewolf-archive", 2);
      else Object.defineProperty(window, "indexedDB", { value: undefined });
    }, newer);
    const blocked = await unavailable.newPage();
    await blocked.goto(archive);
    await blocked.getByRole("alert").getByText(newer ? /Update WereWolf/ : /storage is unavailable/).waitFor();
    await unavailable.close();
  }
  console.log("PASS: archive save, local reopen, backup, fixtures, metadata, cross-tab dedup/delete, quota, corruption and stress");
} finally {
  await browser.close();
}
