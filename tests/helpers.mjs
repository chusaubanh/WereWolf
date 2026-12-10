import assert from "node:assert/strict";

export const base = (process.env.WEREWOLF_TEST_URL ?? "http://127.0.0.1:3000").replace(/\/+$/, "");

// Asserting room API call: POST when there is a body, otherwise GET the room with its game for `code`.
export async function api(token, body, code) {
  const response = await fetch(`${base}/api/room${body ? "" : `?code=${code}&game=1`}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "x-token": token },
    body: body && JSON.stringify(body),
  });
  const data = await response.json();
  assert.ok(response.ok, JSON.stringify(data));
  return data;
}

// A page with reduced motion whose localStorage holds `storage` before any script runs.
export async function openPage(browser, viewport, storage = {}) {
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  await page.addInitScript((entries) => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, storage);
  return page;
}

export const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

export async function prepareDeck(send, room, composition, mode = "manual") {
  const { gameNo, lobbyDeck } = room;
  const { deck } = await send("updateDeck", {
    gameNo, deckRevision: lobbyDeck.deckRevision,
    config: { composition, mode, discussionMinutes: 3 },
  });
  const fields = { gameNo, deckRevision: deck.deckRevision, rosterRevision: deck.rosterRevision };
  const { review } = await send("reviewDeck", { ...fields, acknowledgeWarnings: true });
  return { ...fields, opId: review.reference };
}
