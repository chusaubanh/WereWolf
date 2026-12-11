"use client";
// Tiện ích phía trình duyệt: token thiết bị, gọi API, polling.
import { useEffect, useRef, useState } from "react";
import { connectionOf, fullJitter, HEARTBEAT_MS, pollDelay, SLOW_POLLING_MS, type HttpState, type SyncConnection } from "./backoff.ts";

export function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function safeSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function readHostStorage(key: string): string | null {
  const saved = safeGet(key);
  if (saved !== null) return saved;
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeHostStorage(key: string, value: string): boolean {
  if (safeSet(key, value)) return true;
  try {
    sessionStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeHostStorage(key: string) {
  for (const store of [() => localStorage, () => sessionStorage]) {
    try { store().removeItem(key); } catch {}
  }
}

// Everything private a host device keeps for one room: its token and the offline game backups.
export function clearHostData(code: string) {
  for (const store of [() => localStorage, () => sessionStorage]) {
    try {
      const area = store();
      for (const key of Object.keys(area)) if (key.startsWith(`masoi:game:${code}:`) || key.startsWith(`masoi:deck:${code}:`)) area.removeItem(key);
      if (area.getItem("masoi:lastHost") === code) area.removeItem("masoi:lastHost");
    } catch {}
  }
  removeHostStorage(hostKey(code));
}

let sessionToken: string | undefined;
export function deviceToken(): string {
  let t = safeGet("masoi:device") ?? sessionToken;
  if (!t) {
    t = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, "0")).join("");
    sessionToken = t;
    safeSet("masoi:device", t);
  }
  return t;
}

export const hostKey = (code: string) => `masoi:host:${code}`;

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly retryAfter?: number) {
    super(message);
  }
}

export async function api<T = unknown>(method: "GET" | "POST", token: string, body?: Record<string, unknown>, query = "", signal?: AbortSignal): Promise<T> {
  // A connection that neither answers nor fails must not hold the screen in "saving" for ever: after 20 s it counts as a network error.
  const limit = AbortSignal.timeout(20_000);
  const res = await fetch(`/api/room${query}`, {
    method,
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, limit]) : limit,
    headers: { "Content-Type": "application/json", "x-token": token },
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
  });
  const data = await res.json().catch(() => ({ error: "Lỗi mạng" }));
  if (!res.ok) throw new ApiError(data.error ?? `Lỗi ${res.status}`, res.status, Number(res.headers.get("Retry-After") ?? data.retryAfter) || undefined);
  return data as T;
}

export type Realtime = { url: string; ticket: string; expiresAt: number };

type PollPhase = { stage: string; deadline: number | null; serverNow: number };

/** What a loader tells the scheduler: true = HTTP worked, false = it failed, a number = it failed and asks to wait that many seconds (429). Nothing = superseded or aborted. */
export type PollOutcome = boolean | number | void;
export type Loader = (signal: AbortSignal) => PollOutcome | Promise<PollOutcome>;
export type { SyncConnection };

export const isAbort = (error: unknown) => error instanceof DOMException && error.name === "AbortError";
export const outcomeOf = (error: unknown): PollOutcome =>
  error instanceof ApiError ? (error.status === 429 ? error.retryAfter ?? 1 : error.status >= 500 ? false : true) : false;

/** One refresh at a time. Extra requests while one runs collapse into exactly one trailing refresh. */
function createRefresher(getLoader: () => Loader, report: (state: HttpState) => void) {
  let running: Promise<void> | null = null;
  let trailing = false;
  let ctrl: AbortController | null = null;
  let failures = 0;
  let notBefore = 0;
  let quick = 0; // fast retries left after a wake-up signal failed: the network is often not ready the instant it announces itself
  let wake: ReturnType<typeof setTimeout> | undefined;
  let afterRun: (() => void) | null = null;

  async function run(manual: boolean) {
    const mine = (ctrl = new AbortController());
    // Timer retries stay quietly "offline"; only a real wake-up signal (online, focus, visibility, ready) says "reconnecting".
    if (failures > 0 && manual) report("reconnecting");
    let outcome: PollOutcome;
    try { outcome = await getLoader()(mine.signal); } catch (error) { outcome = isAbort(error) ? undefined : false; }
    if (mine !== ctrl) return; // aborted or replaced: the newer owner reports
    ctrl = null;
    running = null;
    if (outcome === true) { failures = 0; notBefore = 0; quick = 0; report("ok"); }
    else if (outcome === false || typeof outcome === "number") {
      failures++;
      quick = manual ? 3 : Math.max(0, quick - 1);
      if (typeof outcome === "number") notBefore = Date.now() + outcome * 1000;
      report("offline");
    }
    if (trailing) { trailing = false; self.request(true); } else afterRun?.();
  }

  const self = {
    get failures() { return failures; },
    get quick() { return quick; },
    /** The browser says the network is gone: a hint, undone by the next HTTP success. */
    markOffline() { failures = Math.max(failures, 1); report("offline"); },
    onIdle(fn: (() => void) | null) { afterRun = fn; },
    /** requestRefresh: every trigger (ready, changed, visibility, online, focus, interval) ends up here. */
    request(manual = false): Promise<void> {
      if (typeof document !== "undefined" && document.hidden) return Promise.resolve();
      if (running) {
        trailing = true;
        if (manual && failures > 0) report("reconnecting");
        return running;
      }
      const wait = notBefore - Date.now();
      if (wait > 0) {
        clearTimeout(wake);
        wake = setTimeout(() => void self.request(manual), wait + 50);
        return Promise.resolve();
      }
      return (running = run(manual));
    },
    /** Code or token changed, or the page is going away. */
    reset(resume: boolean) {
      ctrl?.abort();
      ctrl = null;
      running = null;
      trailing = false;
      failures = 0;
      notBefore = 0;
      clearTimeout(wake);
      if (resume) afterRun?.();
    },
  };
  return self;
}

/**
 * Timed phases without player actions can run their clocks locally until the next server deadline.
 * Returns the sync state: the connection (live / polling / reconnecting / offline) and whether polling has been the only channel for a while.
 */
export function usePoll(
  fn: Loader,
  intervalMs: number | null,
  phase?: PollPhase,
  realtime?: Realtime,
  keepPolling = false,
  resetKey = "",
): { connection: SyncConnection; slow: boolean } {
  const ref = useRef(fn);
  ref.current = fn;
  const realtimeUrl = realtime?.url;
  // The effect below is keyed on the stable URL; the ticket only matters when (re)connecting.
  const ticketRef = useRef(realtime);
  ticketRef.current = realtime;
  const [liveUrl, setLiveUrl] = useState<string | null>(null);
  const [http, setHttp] = useState<HttpState>("ok");
  const [slow, setSlow] = useState(false);
  const live = Boolean(realtimeUrl && liveUrl === realtimeUrl);
  const pollInterval = live && !keepPolling && intervalMs != null ? Math.max(intervalMs, 15_000) : intervalMs;
  const quiet = phase && (live || phase.stage === "settle" || phase.stage === "announce" || phase.stage === "discussion");
  const remaining = quiet && phase.deadline != null ? phase.deadline - phase.serverNow : null;
  const [refresher] = useState(() => createRefresher(() => ref.current, setHttp));
  const connection = connectionOf(http, Boolean(realtimeUrl), live);

  // Polling as the only channel for more than 30 s is worth saying out loud.
  const polling = connection === "polling";
  useEffect(() => {
    setSlow(false);
    if (!polling) return;
    const timer = setTimeout(() => setSlow(true), SLOW_POLLING_MS);
    return () => clearTimeout(timer);
  }, [polling]);

  // A different room or device token: nothing from the old one may land.
  useEffect(() => {
    refresher.reset(false);
    setHttp("ok");
    return () => refresher.reset(true);
  }, [resetKey, refresher]);

  useEffect(() => {
    const refresh = () => void refresher.request(true);
    const markOffline = () => refresher.markOffline();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("offline", markOffline);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("offline", markOffline);
    };
  }, [refresher]);

  useEffect(() => {
    if (!realtimeUrl) return;
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    let pingSent: number | null = null;
    let disposed = false;

    function schedule() {
      if (disposed || retry != null) return; // never more than one reconnect pending
      retry = setTimeout(() => { retry = undefined; void connect(); }, fullJitter(attempts++));
    }

    async function connect() {
      if (disposed || !realtimeUrl) return;
      if ((ticketRef.current?.expiresAt ?? 0) - Date.now() < 30_000) {
        // The loader refreshes the ticket; give React a moment to pass it down.
        await refresher.request(true);
        await new Promise((resolve) => setTimeout(resolve, 100));
        if (disposed) return;
      }
      const ticket = ticketRef.current?.ticket;
      if (!ticket) return schedule();
      const connection = new WebSocket(realtimeUrl, ["werewolf-v1", ticket]);
      socket = connection;
      pingSent = null;
      connection.addEventListener("message", (event) => {
        if (disposed || socket !== connection || typeof event.data !== "string") return;
        if (event.data === "pong") { pingSent = null; return; }
        try {
          const message = JSON.parse(event.data);
          if (message.type === "ready") {
            attempts = 0;
            pingSent = null;
            setLiveUrl(realtimeUrl);
          }
          if (message.type === "ready" || message.type === "changed") void refresher.request(true);
        } catch {}
      });
      connection.addEventListener("close", () => {
        if (disposed || socket !== connection) return;
        setLiveUrl(null);
        void refresher.request(true);
        schedule();
      });
    }

    void connect();
    // Heartbeat: a ping per interval; no pong for two intervals means the socket is half-dead.
    const heartbeat = setInterval(() => {
      if (socket?.readyState !== WebSocket.OPEN) return;
      if (pingSent != null && Date.now() - pingSent >= 2 * HEARTBEAT_MS) return socket.close();
      if (pingSent == null) {
        pingSent = Date.now();
        socket.send("ping");
      }
    }, HEARTBEAT_MS);
    return () => {
      disposed = true;
      clearInterval(heartbeat);
      clearTimeout(retry);
      socket?.close();
    };
  }, [realtimeUrl, refresher]);

  useEffect(() => {
    if (pollInterval == null) return;
    // A live socket stretches the interval to 15 s, but once requests fail the socket proves nothing: retry at the base rate.
    const activeInterval = pollInterval;
    const due = remaining == null ? null : performance.now() + Math.max(0, remaining) + 150;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let checkedDeadline = false;

    function schedule() {
      if (stopped || document.hidden || timer != null) return;
      const delay = due == null || checkedDeadline ? (refresher.quick > 0 ? 800 + Math.random() * 700 : pollDelay(refresher.failures > 0 ? intervalMs ?? activeInterval : activeInterval, refresher.failures)) : Math.min(15_000, Math.max(0, due - performance.now()));
      timer = setTimeout(() => {
        timer = undefined;
        if (due != null && performance.now() >= due) checkedDeadline = true;
        // Hidden or deferred (Retry-After) requests run later and call onIdle themselves; a hidden tab resumes on visibilitychange.
        void refresher.request();
      }, delay);
    }

    function onVisibility() {
      clearTimeout(timer);
      timer = undefined;
      if (!document.hidden) schedule();
    }

    // Any finished refresh re-arms the timer: a pending long backoff delay must not outlive the success that ended the outage.
    refresher.onIdle(() => { clearTimeout(timer); timer = undefined; schedule(); });
    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      clearTimeout(timer);
      refresher.onIdle(null);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [pollInterval, remaining, refresher]);

  return { connection, slow: slow && connection === "polling" };
}
