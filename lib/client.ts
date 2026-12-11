"use client";
// Tiện ích phía trình duyệt: token thiết bị, gọi API, polling.
import { useEffect, useRef, useState } from "react";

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
  const res = await fetch(`/api/room${query}`, {
    method,
    cache: "no-store",
    signal,
    headers: { "Content-Type": "application/json", "x-token": token },
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
  });
  const data = await res.json().catch(() => ({ error: "Lỗi mạng" }));
  if (!res.ok) throw new ApiError(data.error ?? `Lỗi ${res.status}`, res.status, Number(res.headers.get("Retry-After") ?? data.retryAfter) || undefined);
  return data as T;
}

export type Realtime = { url: string; ticket: string; expiresAt: number };

type PollPhase = { stage: string; deadline: number | null; serverNow: number };

/** Timed phases without player actions can run their clocks locally until the next server deadline. */
export function usePoll(
  fn: () => void | Promise<void>,
  intervalMs: number | null,
  phase?: PollPhase,
  realtime?: Realtime,
  keepPolling = false,
) {
  const ref = useRef(fn);
  ref.current = fn;
  const realtimeUrl = realtime?.url;
  // The effect below is keyed on the stable URL; the ticket only matters when (re)connecting.
  const ticketRef = useRef(realtime);
  ticketRef.current = realtime;
  const [liveUrl, setLiveUrl] = useState<string | null>(null);
  const live = Boolean(realtimeUrl && liveUrl === realtimeUrl);
  const pollInterval = live && !keepPolling && intervalMs != null ? Math.max(intervalMs, 15_000) : intervalMs;
  const quiet = phase && (live || phase.stage === "settle" || phase.stage === "announce" || phase.stage === "discussion");
  const remaining = quiet && phase.deadline != null ? phase.deadline - phase.serverNow : null;

  useEffect(() => {
    if (!realtimeUrl) return;
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    let disposed = false;

    async function connect() {
      if (disposed || !realtimeUrl) return;
      if ((ticketRef.current?.expiresAt ?? 0) - Date.now() < 30_000) {
        // The loader refreshes the ticket; give React a moment to pass it down.
        try { await ref.current(); } catch {}
        await new Promise((resolve) => setTimeout(resolve, 100));
        if (disposed) return;
      }
      const ticket = ticketRef.current?.ticket;
      if (!ticket) {
        retry = setTimeout(connect, Math.min(30_000, 1_000 * 2 ** Math.min(attempts++, 5)));
        return;
      }
      const connection = new WebSocket(realtimeUrl, ["werewolf-v1", ticket]);
      socket = connection;
      connection.addEventListener("message", (event) => {
        if (disposed || socket !== connection || typeof event.data !== "string") return;
        try {
          const message = JSON.parse(event.data);
          if (message.type === "ready") {
            attempts = 0;
            setLiveUrl(realtimeUrl);
          }
          if ((message.type === "ready" || message.type === "changed") && !document.hidden) void ref.current();
        } catch {}
      });
      connection.addEventListener("close", () => {
        if (disposed || socket !== connection) return;
        setLiveUrl(null);
        if (!document.hidden) void ref.current();
        const delay = Math.min(30_000, 1_000 * 2 ** Math.min(attempts++, 5));
        retry = setTimeout(connect, delay);
      });
    }

    connect();
    const keepalive = setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN) socket.send("ping");
    }, 30_000);
    return () => {
      disposed = true;
      clearInterval(keepalive);
      clearTimeout(retry);
      socket?.close();
    };
  }, [realtimeUrl]);

  useEffect(() => {
    if (pollInterval == null) return;
    const activeInterval = pollInterval;
    const due = remaining == null ? null : performance.now() + Math.max(0, remaining) + 150;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    let stopped = false;
    let checkedDeadline = false;

    function schedule() {
      if (stopped || document.hidden || running || timer != null) return;
      const delay = due == null || checkedDeadline ? activeInterval : Math.min(15_000, Math.max(0, due - performance.now()));
      timer = setTimeout(() => {
        timer = undefined;
        void poll();
      }, delay);
    }

    async function poll() {
      if (stopped || document.hidden || running) return;
      if (due != null && performance.now() >= due) checkedDeadline = true;
      running = true;
      try {
        await ref.current();
      } finally {
        running = false;
        schedule();
      }
    }

    function onVisibility() {
      clearTimeout(timer);
      timer = undefined;
      if (!document.hidden) void poll();
    }

    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [pollInterval, remaining]);
}
