import assert from "node:assert/strict";

export const base = (process.env.WEREWOLF_TEST_URL ?? "http://127.0.0.1:3100").replace(/\/+$/, "");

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

export async function checkDeckChoices(group) {
  // A mouse click leaves the cover raised by its hover transition, even at phone widths.
  await group.page().mouse.move(0, 0);
  await group.evaluate(async element => {
    await document.fonts.ready;
    const transitions = element.getAnimations({ subtree: true })
      .filter(animation => animation instanceof CSSTransition && animation.transitionProperty === "transform");
    await Promise.all(transitions.map(animation => animation.finished));
  });
  const rows = await group.locator("button").evaluateAll(buttons => buttons.map(button => {
    const label = button.querySelector(".deck-choice-short");
    const image = button.querySelector("img");
    return {
      top: image.getBoundingClientRect().top,
      singleLine: label.offsetHeight > 0 && label.offsetHeight <= Math.ceil(parseFloat(getComputedStyle(label).lineHeight)),
    };
  }));
  assert.equal(rows.length, 3);
  assert.ok(rows.every(row => row.singleLine && Math.abs(row.top - rows[0].top) < 1), JSON.stringify(rows));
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
