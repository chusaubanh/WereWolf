import { Redis } from "@upstash/redis";

const TTL = 60 * 60 * 24;

interface KV {
  read(key: string): Promise<string | null>;
  compareAndSet(key: string, previous: string | null, next: string): Promise<boolean>;
  legacySeats(key: string): Promise<Record<string, string>>;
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
  if (url && token) return cached = redisKV(url, token);
  if (process.env.NODE_ENV !== "production") return cached = memoryKV();
  throw new Error("Thiếu cấu hình Redis (KV_REST_API_URL / KV_REST_API_TOKEN).");
}
