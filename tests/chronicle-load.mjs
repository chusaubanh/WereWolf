import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { isPublishedChronicle, chronicleStatistics } from "../lib/chronicle.ts";
import { api, base, prepareDeck } from "./helpers.mjs";

// Sequential long-game fixture, only against a disposable local backend.
assert.equal(new URL(base).hostname, "127.0.0.1");
const compareBaseline = process.argv.includes("--baseline");
const requestedSizes = process.argv.slice(2).filter((argument) => argument !== "--baseline");
const sizes = requestedSizes.length ? requestedSizes.map(Number) : [7, 15, 20];
const nights = 30;
const bytes = (value) => Buffer.byteLength(JSON.stringify(value));
for (const seatCount of sizes) {
  assert.ok([7, 15, 20].includes(seatCount));
  const { code, hostToken } = await api("", { action: "create", seatCount });
  const players = Array.from({ length: seatCount }, () => randomUUID());
  for (const [index, token] of players.entries()) {
    await api(token, { action: "seat", code, seat: index + 1, name: `Fixture ${index + 1}` });
  }
  const read = (token = hostToken) => api(token, undefined, code);
  const send = (action, fields) => api(hostToken, { action, code, gameNo: 1, ...fields });
  const dealt = await send("deal", await prepareDeck(send, (await read()).room, { wolf: 1, villager: seatCount - 1 }));
  const wolfSeat = Number(Object.entries((await read()).room.roles).find(([, role]) => role === "wolf")[0]);
  for (let night = 1; night <= nights; night++) {
    const state = await read();
    const nightFields = { gameRevision: state.gameRevision, draftRevision: state.manualDraft.revision };
    await send("manualPreviewNight", { ...nightFields, allowIncomplete: true });
    const dawn = await send("manualPublishNight", { ...nightFields, opId: `fixture-night-${night}` });
    const { draft } = await send("manualSaveDay", { gameRevision: dawn.gameRevision, draftRevision: 0,
      decision: { kind: "direct", seat: night === nights ? wolfSeat : null } });
    const dayFields = { gameRevision: dawn.gameRevision, draftRevision: draft.revision };
    const { review } = await send("manualPreviewDay", dayFields);
    const day = await send("manualPublishDay", { ...dayFields, reference: review.reference, opId: review.reference });
    if (night < nights) await send("manualStartNight", { gameRevision: day.gameRevision, opId: `fixture-start-night-${night + 1}` });
  }
  const before = await read(players[0]);
  assert.ok(!("finished" in before));
  if (!compareBaseline) assert.ok(!JSON.stringify(before).includes(dealt.gameId));
  const host = await read();
  const { finished } = await send("manualPublishFinish", { gameRevision: host.gameRevision, opId: "fixture-finish" });
  if (compareBaseline) {
    assert.equal(finished.gameId, undefined);
    assert.equal(finished.events.filter(({ fact }) => fact.kind === "morning").length, nights);
    assert.equal(finished.events.filter(({ fact }) => fact.kind === "vote").length, nights);
  } else {
    assert.ok(isPublishedChronicle(finished));
    assert.equal(finished.gameId, dealt.gameId);
    assert.equal(chronicleStatistics(finished).completedNights.count, nights);
    assert.equal(chronicleStatistics(finished).votes.count, nights);
  }
  const latencies = [];
  let published;
  for (let index = 0; index < 5; index++) {
    const start = performance.now();
    published = await read(players[index]);
    latencies.push(performance.now() - start);
    assert.deepEqual(published.finished, finished);
  }
  const measurement = { seatCount, nights, events: finished.events.length, preFinishBytes: bytes(before),
    publishedBytes: bytes(published), snapshotBytes: bytes(finished), publishedMedianMs: Math.round(latencies.sort((a, b) => a - b)[2]) };
  const secret = process.env.WEREWOLF_V2_SECRET;
  const realtime = published.realtime;
  if (secret && realtime) {
    const url = new URL(realtime.url);
    assert.equal(url.hostname, "127.0.0.1");
    url.protocol = "http:";
    url.pathname = url.pathname.replace(/\/ws$/, "/state");
    const response = await fetch(url, { headers: { Authorization: `Bearer ${secret}` } });
    assert.equal(response.status, 200);
    measurement.storedRoomBytes = Buffer.byteLength((await response.json()).raw);
  }
  console.log(JSON.stringify(measurement));
}
