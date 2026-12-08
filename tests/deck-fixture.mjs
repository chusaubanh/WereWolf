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
