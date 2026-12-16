import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

const origin = "http://127.0.0.1:3268";
const secret = "chronicle-ttl-local-fixture-only";
const workerSource = readFileSync("cloudflare/werewolf-ws/worker.js", "utf8");
const shortened = workerSource.replace("const MANAGED_TTL_MS = 24 * 60 * 60 * 1000;", "const MANAGED_TTL_MS = 5_000;");
assert.notEqual(shortened, workerSource);
const worker = new Miniflare(convertV4MiniflareOptions({
  modules: true, script: shortened, compatibilityDate: "2026-12-01",
  durableObjects: { ROOMS: "Room" }, bindings: { WEREWOLF_V2_SECRET: secret },
}));
let server;
try {
  const workerUrl = await worker.ready;
  server = spawn(process.execPath, [
    "--require", "./tests/fixtures/chronicle-ttl-preload.cjs",
    "./node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", new URL(origin).port,
  ], {
    stdio: ["ignore", "inherit", "inherit"],
    env: {
      ...process.env,
      NEXT_PUBLIC_WS_URL: `ws://127.0.0.1:${workerUrl.port}`,
      WEREWOLF_V2_SECRET: secret,
      WEREWOLF_RECOVERY_KEY: "chronicle-ttl-local-recovery-fixture-only",
      CHRONICLE_TEST_BUILT_WORKER_ORIGIN: process.env.CHRONICLE_TEST_BUILT_WORKER_ORIGIN ?? "http://127.0.0.1:8788",
      CHRONICLE_TEST_WORKER_PORT: workerUrl.port,
      CHRONICLE_TEST_FIXED_CODE: "1",
      KV_REST_API_URL: "", KV_REST_API_TOKEN: "", UPSTASH_REDIS_REST_URL: "", UPSTASH_REDIS_REST_TOKEN: "",
    },
  });
  let ready = false;
  for (let tries = 0; tries < 100 && server.exitCode === null; tries++) {
    ready = Boolean(await fetch(origin).then((response) => response.ok, () => false));
    if (ready) break;
    await setTimeout(100);
  }
  assert.ok(ready, "Isolated Next server did not start");
  process.env.WEREWOLF_TEST_URL = origin;
  const { setup } = await import("./chronicle-lifecycle.mjs");
  const first = await setup({ wolf: 1, villager: 2 }, "Previous");
  await first.dawn();
  await first.vote(first.seat("wolf"));
  const previous = await first.finish();
  const query = new URL(`/api/room?code=${first.code}&game=1`, origin);
  const privateState = new URL(`/api/rooms/${first.code}/state?managed=1`, workerUrl);
  const headers = { Authorization: `Bearer ${secret}` };
  assert.equal((await fetch(privateState, { headers })).status, 200);
  let absent;
  for (let tries = 0; tries < 45; tries++) {
    absent = (await fetch(query, { headers: { "x-token": first.players[0] } })).status;
    if (absent === 404) break;
    await setTimeout(200);
  }
  assert.equal(absent, 404);
  assert.equal((await fetch(privateState, { headers })).status, 404);
  const second = await setup({ wolf: 1, villager: 2 }, "Replacement");
  assert.equal(second.code, first.code);
  assert.notEqual(second.dealt.gameId, previous.gameId);
  assert.ok(second.dealt.startedAt > previous.publishedAt);
  const denied = await fetch(query, {
    method: "POST", headers: { "x-token": first.hostToken, "content-type": "application/json" },
    body: JSON.stringify({ action: "reset", code: first.code, gameNo: 1 }),
  });
  assert.equal(denied.status, 403);
  await second.record("wolf", [second.seat("villager")]);
  await second.dawn();
  const replacement = await second.finish();
  assert.notEqual(replacement.winner.label, previous.winner.label);
  assert.ok(replacement.roster.every(({ displayName }) => displayName.startsWith("Replacement ")));
  for (const token of [first.hostToken, ...first.players]) {
    const oldViewer = await second.read(token);
    assert.equal(oldViewer.finished, undefined);
    assert.ok(!JSON.stringify(oldViewer).includes(previous.gameId));
    assert.ok(!JSON.stringify(oldViewer).includes(replacement.gameId));
  }
  console.log(`PASS: ${first.code} expired in the Worker and was reissued with a distinct gameId, winner, roster and authorization`);
} finally {
  server?.kill();
  await worker.dispose();
}
