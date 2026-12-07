"use client";
// Tiện ích phía trình duyệt: token thiết bị, gọi API, polling.
import { useEffect, useRef } from "react";

export function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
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
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function api<T = unknown>(method: "GET" | "POST", token: string, body?: Record<string, unknown>, query = ""): Promise<T> {
  const res = await fetch(`/api/room${query}`, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json", "x-token": token },
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
  });
  const data = await res.json().catch(() => ({ error: "Lỗi mạng" }));
  if (!res.ok) throw new ApiError(data.error ?? `Lỗi ${res.status}`, res.status);
  return data as T;
}

/** Gọi fn định kỳ, tạm dừng khi tab bị ẩn; gọi ngay khi tab hiện lại. */
export function usePoll(fn: () => void, intervalMs: number | null) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (intervalMs == null) return;
    let id: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (id == null) id = setInterval(() => ref.current(), intervalMs);
    };
    const stop = () => {
      if (id != null) clearInterval(id);
      id = null;
    };
    const onVis = () => {
      if (document.hidden) stop();
      else {
        ref.current();
        start();
      }
    };
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [intervalMs]);
}
