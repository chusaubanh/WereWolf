import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = process.env.WEREWOLF_TEST_URL ?? "http://127.0.0.1:3267";
const api = new URL("/api/room", base);

async function post(body, token = "") {
  const response = await fetch(api, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-token": token },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, 200);
  return response.json();
}

const { code, hostToken } = await post({ action: "create", seatCount: 3 });
api.searchParams.set("code", code);
const playerToken = randomUUID();

async function read(token = "") {
  const response = await fetch(api, { headers: { "x-token": token } });
  assert.equal(response.status, 200);
  return response.json();
}

const room = await read();
assert.ok(room.realtimeUrl, "V2 provides a WebSocket URL");
const privateUrl = new URL(room.realtimeUrl);
privateUrl.protocol = privateUrl.protocol === "wss:" ? "https:" : "http:";
privateUrl.pathname = privateUrl.pathname.replace(/\/ws$/, "/state");
const privateResponse = await fetch(privateUrl);
assert.equal(privateResponse.status, 401, "Raw room state requires service authorization");

const socket = new WebSocket(room.realtimeUrl);
function expectMessage(type) {
  return new Promise((resolve, reject) => {
    const listener = (event) => {
      const data = JSON.parse(event.data);
      if (data.type !== type) return;
      socket.removeEventListener("message", listener);
      clearTimeout(timer);
      resolve(data);
    };
    const timer = setTimeout(() => {
      socket.removeEventListener("message", listener);
      reject(new Error(`Missing WebSocket message: ${type}`));
    }, 10_000);
    socket.addEventListener("message", listener);
  });
}

try {
  assert.deepEqual(await expectMessage("ready"), { type: "ready" });
  const changed = expectMessage("changed");
  await post({ action: "seat", code, seat: 1, name: "V2 test" }, playerToken);
  assert.deepEqual(await changed, { type: "changed" }, "Socket does not send the room snapshot");
  const host = await read(hostToken);
  assert.equal(host.seats["1"], "V2 test");
  const player = await read(playerToken);
  assert.equal(player.mySeat, 1);
  assert.equal("hostToken" in player || "roles" in player, false);
  console.log("PASS: Cloudflare V2 storage, unauthorized read protection, and WebSocket invalidation");
} finally {
  socket.close();
}
