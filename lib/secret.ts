// Stable across serverless instances: never a per-process random value.
export function reviewSecret(env: Record<string, string | undefined> = process.env) {
  const secret = env.WEREWOLF_V2_SECRET ?? env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
  if (secret) return secret;
  if (env.NODE_ENV === "production") throw new Error("Missing review secret");
  return "werewolf-dev-review-secret";
}
