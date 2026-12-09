import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const base = process.env.WEREWOLF_TEST_URL ?? "http://127.0.0.1:3000";
const output = process.env.WEREWOLF_SPEC08_SCREENSHOTS;
if (output) await mkdir(output, { recursive: true });

async function api(token, body, code) {
  const result = await fetch(`${base}/api/room${body ? "" : `?code=${code}&game=1`}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "x-token": token },
    body: body && JSON.stringify(body),
  });
  const data = await result.json();
  assert.ok(result.ok, JSON.stringify(data));
  return data;
}

const browser = await chromium.launch({ executablePath: process.env.WEREWOLF_CHROMIUM_EXECUTABLE });
async function snapshot(page, name) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Overflow in ${name}`);
  if (!output) return;
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.evaluate(async () => {
    const images = [...document.images].filter((img) => {
      const rect = img.getBoundingClientRect();
      return rect.height > 0 && rect.top < innerHeight && rect.bottom > 0;
    });
    await Promise.all(images.map((img) => img.decode()));
  });
  await page.screenshot({ path: join(output, `${name}.png`) });
}

try {
  const collection = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
  await collection.addInitScript(() => localStorage.setItem("masoi:language", "en"));
  await collection.goto(`${base}/decks`);
  await collection.getByRole("heading", { name: "Decks", exact: true }).waitFor();
  await snapshot(collection, "01-deck-collection-desktop");
  await collection.setViewportSize({ width: 390, height: 844 });
  await snapshot(collection, "02-deck-collection-mobile");
  await collection.close();

  for (const secret of [false, true]) {
    const { code, hostToken } = await api("", { action: "create", seatCount: 7 });
    const guests = ["Mina", "Theo", "Linh", "Bea", "Kai", "Jules", "Noa"];
    const tokens = [];
    for (const [index, name] of guests.entries()) {
      const token = crypto.randomUUID();
      tokens.push(token);
      await api(token, { action: "seat", code, name, seat: index + 1 });
    }
    const host = await browser.newPage({ viewport: { width: 1440, height: 1060 }, reducedMotion: "reduce" });
    await host.addInitScript(({ code, hostToken }) => {
      localStorage.setItem("masoi:language", "en");
      localStorage.setItem(`masoi:host:${code}`, hostToken);
    }, { code, hostToken });
    await host.goto(`${base}/host/${code}`);
    const spectators = await Promise.all(tokens.slice(0, 2).map(async (token, index) => {
      const player = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
      await player.addInitScript(({ token, name }) => {
        localStorage.setItem("masoi:device", token);
        localStorage.setItem("masoi:name", name);
        localStorage.setItem("masoi:language", "en");
      }, { token, name: guests[index] });
      await player.goto(`${base}/p/${code}`);
      await player.getByRole("heading", { name: "Waiting for the deal" }).waitFor();
      assert.equal(await player.getByRole("textbox").count(), 0);
      return player;
    }));
    const editor = host.locator(".advanced-deck");
    const button = (name) => editor.getByRole("button", { name, exact: true });
    if (!secret) {
      await button("Expanded Werewolf").click();
      await host.getByText("Setup saved", { exact: true }).waitFor();
      await snapshot(host, "03-host-lobby-desktop");
      await button("Roles").click();
      await editor.getByRole("searchbox", { name: "Search roles" }).fill("seer");
      await snapshot(host, "04-character-selection-desktop");
    }
    await button("Decks").click();
    await button("Double Face").click();
    if (secret) {
      await button("Choose Double Face variant").click();
      await editor.getByLabel("Double Face variant").selectOption("double-secret-roles");
    }
    const label = secret ? "Two secret cards" : "Public role, secret faction";
    await Promise.all(spectators.map((player) => player.getByText(new RegExp(label)).waitFor()));
    if (!secret) await snapshot(spectators[0], "05-player-lobby-mobile");
    await button("Review deck").click();
    await button("Deal roles at random").click();
    await host.getByRole("tab", { name: "Seats & Roles" }).click();
    const readHost = () => api(hostToken, undefined, code);
    const { game } = await readHost();
    if (!secret) await snapshot(host, "06-double-face-god-view-desktop");

    for (const [i, player] of spectators.entries()) {
      await player.getByRole("button", { name: secret ? "Second card" : "Faction card", exact: true }).click();
      const hidden = player.locator(".rolecard");
      assert.equal(await hidden.getAttribute("data-face"), "back");
      assert.equal(await hidden.getAttribute("data-team"), null);
      await hidden.focus();
      await player.keyboard.down("Space");
      await player.locator(".rolecard[data-face=front]").waitFor();
      if (i === 0 && secret && output) await player.screenshot({ path: join(output, "07-double-face-mortal-view-mobile.png") });
      await player.keyboard.up("Space");
      await player.locator(".rolecard[data-face=back]").waitFor();
      await player.keyboard.down("Space");
      await player.locator(".rolecard[data-face=front]").waitFor();
      await player.evaluate(() => window.dispatchEvent(new Event("blur")));
      await player.locator(".rolecard[data-face=back]").waitFor();
      await player.keyboard.up("Space");
      assert.equal(await player.getByText("Public roles at the table", { exact: true }).count(), secret ? 0 : 1);
    }
    const gm = async (action, fields = {}) => {
      const { gameRevision } = await readHost();
      return api(hostToken, { action, code, gameNo: 1, gameRevision, ...fields });
    };
    for (const [seat, hand] of Object.entries(game.doubleFace.hands)) {
      if (!hand.includes("wolf")) continue;
      const result = await gm("manualOverride", { override: { kind: "kill", seat: Number(seat), reason: "Test fixture" } });
      if (result.game.pendingHunter) {
        const { review } = await gm("manualPreviewHunter", { seat: null });
        await gm("manualResolveHunter", { seat: null, reference: review.reference, opId: review.reference });
      }
    }
    for (const token of tokens.slice(0, 2)) assert.equal((await api(token, undefined, code)).finished, undefined);
    await gm("manualPublishFinish", { opId: "finish-double-face" });
    for (const player of spectators) {
      await player.getByRole("heading", { name: "All role cards revealed", exact: true }).waitFor();
      assert.equal(await player.locator(".recap-hand img").count(), 14);
    }
    if (secret) await snapshot(spectators[0], "08-double-face-recap-mobile");
    await Promise.all([host.close(), ...spectators.map((page) => page.close())]);
  }
  console.log("PASS: Double Face browser setup, two clients, both privacy modes, hold to reveal, and two-card recap");
} finally {
  await browser.close();
}
