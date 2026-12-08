import { Redis } from "@upstash/redis";

const TTL = 60 * 60 * 24;

interface KV {
  read(key: string): Promise<string | null>;
  compareAndSet(key: string, previous: string | null, next: string, notify?: boolean): Promise<boolean>;
  legacySeats(key: string): Promise<Record<string, string>>;
  realtimeUrl?(key: string): string;
}

function durableKV(base: string, secret: string, legacy?: KV, legacyUntil = 0): KV {
  function endpoint(key: string, channel: "state" | "ws") {
    const code = /^masoi:room:([A-Z0-9]{4})$/.exec(key)?.[1];
    if (!code) throw new Error("Invalid room storage key");
    const url = new URL(`/api/rooms/${code}/${channel}?managed=1`, base);
    const secure = url.protocol === "wss:" || url.protocol === "https:";
    url.protocol = channel === "ws" ? (secure ? "wss:" : "ws:") : (secure ? "https:" : "http:");
    return url.toString();
  }

  function request(key: string, method: "GET" | "PUT", body?: string) {
    return fetch(endpoint(key, "state"), {
      method,
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body,
    });
  }

  async function readDurable(key: string) {
    const response = await request(key, "GET");
    if (response.status === 404) {
      const data = await response.json() as { error?: string; path?: string };
      if (data.error === "not_found" && !data.path) return null;
    }
    if (!response.ok) throw new Error(`Cloudflare room read failed (${response.status})`);
    const data = await response.json() as { raw?: string };
    if (typeof data.raw !== "string") throw new Error("Invalid Cloudflare room response");
    return data.raw;
  }

  async function writeDurable(key: string, previous: string | null, next: string, notify: boolean) {
    const response = await request(key, "PUT", JSON.stringify({ previous, next, notify }));
    if (response.status === 409) return false;
    if (!response.ok) throw new Error(`Cloudflare room write failed (${response.status})`);
    const data = await response.json() as { ok?: boolean };
    if (data.ok !== true) throw new Error("Invalid Cloudflare commit response");
    return true;
  }

  function oldStore() {
    return Date.now() < legacyUntil ? legacy : undefined;
  }

  return {
    async read(key) {
      const current = await readDurable(key);
      return current ?? await oldStore()?.read(key) ?? null;
    },
    async compareAndSet(key, previous, next, notify = false) {
      const previousStore = oldStore();
      if (previous === null) {
        if (previousStore && await previousStore.read(key) !== null) return false;
        return writeDurable(key, null, next, notify);
      }
      if (await writeDurable(key, previous, next, notify)) return true;
      if (!previousStore || await readDurable(key) !== null || await previousStore.read(key) !== previous) return false;
      return writeDurable(key, null, next, notify);
    },
    async legacySeats(key) { return await oldStore()?.legacySeats(key) ?? {}; },
    realtimeUrl: (key) => endpoint(key, "ws"),
  };
}

// Compare the exact snapshot inside Redis, then replace it and refresh the TTL together.
const COMMIT = `
local current = redis.call("GET", KEYS[1])
if ARGV[1] == "missing" then
  if current then return 0 end
elseif current ~= ARGV[2] then
  return 0
end
redis.call("SET", KEYS[1], ARGV[3], "EX", ARGV[4])
return 1
`;

function redisKV(url: string, token: string): KV {
  const redis = new Redis({ url, token, automaticDeserialization: false });
  return {
    read: (key) => redis.get<string>(key),
    async compareAndSet(key, previous, next) {
      const result = await redis.eval(COMMIT, [key], [previous === null ? "missing" : "present", previous ?? "", next, TTL]);
      return result === 1;
    },
    async legacySeats(key) {
      const raw = await redis.hgetall(key) as unknown;
      if (!Array.isArray(raw)) return (raw as Record<string, string>) ?? {};
      const entries: [string, string][] = [];
      for (let i = 0; i + 1 < raw.length; i += 2) entries.push([String(raw[i]), String(raw[i + 1])]);
      return Object.fromEntries(entries);
    },
  };
}

function memoryKV(): KV {
  const global = globalThis as typeof globalThis & { __masoiMem?: { kv: Map<string, { v: string; exp: number }>; h: Map<string, Map<string, string>> } };
  global.__masoiMem ??= { kv: new Map(), h: new Map() };
  const { kv, h } = global.__masoiMem;
  function read(key: string) {
    const now = Date.now();
    for (const [id, entry] of kv) if (entry.exp <= now) kv.delete(id);
    return kv.get(key)?.v ?? null;
  }
  return {
    async read(key) { return read(key); },
    async compareAndSet(key, previous, next) {
      if (read(key) !== previous) return false;
      kv.set(key, { v: next, exp: Date.now() + TTL * 1000 });
      return true;
    },
    async legacySeats(key) { return Object.fromEntries(h.get(key) ?? []); },
  };
}

let cached: KV | undefined;
export function kv(): KV {
  if (cached) return cached;
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  const legacyStore = url && token ? redisKV(url, token) : undefined;
  const durableSecret = process.env.WEREWOLF_V2_SECRET;
  if (durableSecret) {
    const base = process.env.NEXT_PUBLIC_WS_URL;
    if (!base || !/^wss?:\/\//.test(base)) throw new Error("Missing NEXT_PUBLIC_WS_URL");
    const legacyUntil = Date.parse(process.env.WEREWOLF_V2_LEGACY_UNTIL ?? "");
    return cached = durableKV(base, durableSecret, legacyUntil > Date.now() ? legacyStore : undefined, legacyUntil);
  }
  if (legacyStore) return cached = legacyStore;
  if (process.env.NODE_ENV !== "production") return cached = memoryKV();
  throw new Error("Thiếu cấu hình Redis (KV_REST_API_URL / KV_REST_API_TOKEN).");
}
