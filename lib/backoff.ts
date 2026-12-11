// Pure timing and status rules for usePoll, kept apart so they can be tested without a browser.
export const HEARTBEAT_MS = 25_000;
export const SLOW_POLLING_MS = 30_000;

export type HttpState = "ok" | "offline" | "reconnecting";
export type SyncConnection = "live" | "polling" | "reconnecting" | "offline";

/** Full jitter: uniform in [0, min(cap, base * 2^attempt)). A 250 ms floor keeps a lucky draw from hammering. */
export function fullJitter(attempt: number, rand: () => number = Math.random, base = 1_000, cap = 30_000) {
  return Math.max(250, Math.floor(rand() * Math.min(cap, base * 2 ** Math.min(attempt, 10))));
}

/** Delay before the next poll: the plain interval while healthy, then exponential with equal jitter, never below the interval and never above 4 s so recovery after an outage stays within about one extra interval. */
export function pollDelay(interval: number, failures: number, rand: () => number = Math.random) {
  if (failures <= 0) return interval;
  const ceiling = Math.min(4_000, interval * 2 ** Math.min(failures, 10));
  return Math.max(interval, Math.floor(ceiling / 2 + (rand() * ceiling) / 2));
}

/** With no socket configured HTTP polling is the designed channel, so it counts as live. */
export function connectionOf(http: HttpState, socketConfigured: boolean, socketReady: boolean): SyncConnection {
  if (http !== "ok") return http;
  return socketConfigured && !socketReady ? "polling" : "live";
}
