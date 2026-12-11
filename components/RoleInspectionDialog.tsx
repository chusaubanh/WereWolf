"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, ExternalLink, Link2, X } from "lucide-react";
import { LanguageSwitch, useTranslate } from "@/components/Language";
import { useInspection } from "@/components/Inspection";
import { preloadRoleArt } from "@/components/RoleArt";
import { RoleView } from "@/components/RoleDetail";
import { ROLES, type RoleId } from "@/lib/roles";

const FOCUSABLE = 'a[href], button:not(:disabled), input, select, textarea, [tabindex]:not([tabindex="-1"])';
const EDGE = 24;   // px from the screen edge where the OS back gesture lives: never start a swipe there
const LOCK = 48;   // horizontal travel that turns a touch into a swipe

// Lock the page behind the dialog without moving it (iOS-safe: fixed body + negative top), and restore it exactly.
function useScrollLock(restoreOnPath: string | null) {
  useEffect(() => {
    const { body, documentElement: html } = document;
    const y = window.scrollY;
    const savedStyle = body.getAttribute("style");
    const gutter = window.innerWidth - html.clientWidth;
    Object.assign(body.style, { position: "fixed", top: `-${y}px`, left: "0", right: "0", width: "100%" });
    if (gutter > 0) body.style.paddingRight = `${gutter}px`;
    return () => {
      if (savedStyle === null) body.removeAttribute("style"); else body.setAttribute("style", savedStyle);
      // Only the page that was behind the overlay gets its scroll back; a deck link lands on its own page.
      if (restoreOnPath && location.pathname === restoreOnPath) {
        const behavior = html.style.scrollBehavior;
        html.style.scrollBehavior = "auto";
        window.scrollTo(0, y);
        html.style.scrollBehavior = behavior;
      }
    };
  }, [restoreOnPath]);
}

export function RoleInspectionDialog({ id }: { id: RoleId }) {
  const t = useTranslate();
  const router = useRouter();
  const { session, remember } = useInspection();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const info = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const requested = useRef<RoleId | null>(null); // the card a fast second press must continue from
  const swipe = useRef<{ x: number; y: number; locked: boolean } | null>(null);
  const first = useRef(true);
  const sourcePath = session ? new URL(session.sourceHref, location.origin).pathname : null;
  const [copied, setCopied] = useState<"" | "ok" | "fail">("");
  const [announcement, setAnnouncement] = useState("");
  const [swap, setSwap] = useState<"next" | "prev" | "fade" | undefined>(); // how the content last changed; unset on first open

  const ids = session?.ids ?? [];
  const index = ids.indexOf(id);
  const inList = index >= 0;
  const prevId = inList ? ids[index - 1] : undefined;
  const nextId = inList ? ids[index + 1] : undefined;
  const name = t(ROLES[id].name);

  useEffect(() => {
    const d = dialog.current!;
    if (!d.open) d.showModal();
    closeButton.current?.focus();
    return () => {
      d.close();
      // Native close() restores focus to the clicked link in most browsers; do it explicitly for Safari and for the card
      // the session was opened from. Skip when the user navigated to another page.
      if (session && location.pathname === sourcePath) {
        const card = document.querySelector<HTMLElement>(`[data-role-id="${session.cardId}"] a`);
        (card ?? document.querySelector<HTMLElement>("h1"))?.focus({ preventScroll: true });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opened once per mount; session only matters at unmount
  }, []);

  // Declared after the dialog effect on purpose: cleanups run in declaration order, so close() and the preventScroll
  // refocus happen while the body is still locked, and the scroll is restored last (a native refocus would scroll it).
  useScrollLock(sourcePath);

  // A new card: remember it as the way back from related cards, start at the top, announce it, recover lost focus.
  useEffect(() => {
    remember(id);
    if (requested.current === id) requested.current = null;
    setCopied("");
    const el = info.current;
    if (el) { el.scrollTop = 0; if (el.parentElement) el.parentElement.scrollTop = 0; }
    if (first.current) { first.current = false; return; }
    setAnnouncement(inList ? t(`${name}, lá ${index + 1} / ${ids.length}`) : name);
    // the focused Prev/Next may have just become disabled at an edge
    if (document.activeElement === document.body) {
      const fallback = dialog.current?.querySelector<HTMLElement>(".ci-nav:not(:disabled)");
      if (fallback) fallback.focus(); else closeButton.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- announce on card change only, not on language change
  }, [id]);

  // Warm the two neighbours' art unless the user asked to save data.
  useEffect(() => {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    for (const neighbour of [prevId, nextId]) if (neighbour) preloadRoleArt(neighbour, "modal");
  }, [prevId, nextId]);

  // Back only when this session pushed the entry; otherwise there is nothing safe to go back to.
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    if (session) router.back(); else router.push("/features", { scroll: false });
  };
  // Prev/Next/related REPLACE the entry, so one Back always returns to the source however many cards were seen.
  const show = (target: RoleId, how: "next" | "prev" | "fade" = "fade") => {
    if (closing.current || target === (requested.current ?? id)) return; // compare with the card already requested, the URL can be ahead of this render
    setSwap(how);
    requested.current = target;
    router.replace(`/roles/${target}`, { scroll: false });
  };
  const step = (delta: 1 | -1) => {
    const from = ids.indexOf(requested.current ?? id);
    const target = from >= 0 ? ids[from + delta] : undefined;
    if (target) show(target, delta > 0 ? "next" : "prev");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      const typing = (event.target as HTMLElement).closest("input, textarea, select, [contenteditable]:not([contenteditable=false])");
      if (typing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !inList) return;
      event.preventDefault();
      step(event.key === "ArrowRight" ? 1 : -1);
      return;
    }
    if (event.key !== "Tab") return;
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (!items.length) return;
    const head = items[0], tail = items[items.length - 1];
    if (event.shiftKey && document.activeElement === head) { event.preventDefault(); tail.focus(); }
    else if (!event.shiftKey && document.activeElement === tail) { event.preventDefault(); head.focus(); }
  };

  // Horizontal swipe on the art only. Vertical travel cancels it, text/buttons/links never start one, and touches that
  // begin at the screen edge are left to the OS back gesture. touch-action: pan-y keeps vertical scrolling native.
  const artProps = !inList || ids.length < 2 ? undefined : {
    onPointerDown: (e: PointerEvent) => {
      swipe.current = null;
      if (e.pointerType === "mouse" || e.clientX < EDGE || e.clientX > window.innerWidth - EDGE) return;
      if ((e.target as HTMLElement).closest("a, button, input, textarea, select")) return;
      swipe.current = { x: e.clientX, y: e.clientY, locked: false };
    },
    onPointerMove: (e: PointerEvent) => {
      const s = swipe.current;
      if (!s || s.locked) return;
      const dx = Math.abs(e.clientX - s.x), dy = Math.abs(e.clientY - s.y);
      if (dy > 12 && dy > dx) swipe.current = null;
      else if (dx >= LOCK && dx > dy * 1.5) s.locked = true;
    },
    onPointerUp: (e: PointerEvent) => {
      const s = swipe.current;
      swipe.current = null;
      if (s?.locked) step(e.clientX < s.x ? 1 : -1);
    },
    onPointerCancel: () => { swipe.current = null; },
  };

  const fullPage = `/roles/${id}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(new URL(fullPage, location.origin).href); setCopied("ok"); }
    catch { setCopied("fail"); }
  };
  const back = session && !inList ? session.lastInList : null;

  return (
    <dialog ref={dialog} className="card-inspect" aria-labelledby="ci-title" data-swap={swap}
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
      onKeyDown={onKeyDown}>
      <header className="ci-head">
        <span className="ci-count">{inList ? `${index + 1} / ${ids.length}` : session ? t("Ngoài danh sách đang xem") : ""}</span>
        <LanguageSwitch />
        <button ref={closeButton} type="button" className="ci-close" onClick={close} aria-label={t("Đóng")}><X size={22} aria-hidden="true" /></button>
      </header>
      <RoleView id={id} variant="modal" infoRef={info} artProps={artProps} footer={
        <div className="ci-links">
          <a className="btn" href={fullPage}>{t("Mở trang đầy đủ")} <ExternalLink size={17} aria-hidden="true" /></a>
          <button type="button" className="btn" onClick={copy}><Link2 size={17} aria-hidden="true" /> {t("Sao chép link")}</button>
          <p className="ci-copy" role="status">{copied === "ok" ? t("Đã sao chép link.") : copied === "fail" ? t("Không sao chép được, hãy dùng liên kết Mở trang đầy đủ.") : ""}</p>
        </div>
      } />
      {inList && ids.length > 1 && <footer className="ci-foot">
        <button type="button" className="btn ci-nav" disabled={!prevId} aria-label={t("Lá trước")} onClick={() => step(-1)}><ChevronLeft size={20} aria-hidden="true" /> {t("Trước")}</button>
        <button type="button" className="btn ci-nav" disabled={!nextId} aria-label={t("Lá sau")} onClick={() => step(1)}>{t("Tiếp")} <ChevronRight size={20} aria-hidden="true" /></button>
      </footer>}
      {back && <footer className="ci-foot">
        <button type="button" className="btn ci-nav ci-back" onClick={() => show(back)}><ChevronLeft size={20} aria-hidden="true" /> {t(`Quay về ${t(ROLES[back].name)}`)}</button>
      </footer>}
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
    </dialog>
  );
}

/** The single dialog, kept mounted while the slot moves between roles. Hidden whenever the URL leaves /roles/* (the pathname can change a commit before the slot reports the new id). */
export function InspectionHost() {
  const { active } = useInspection();
  const pathname = usePathname();
  return active && pathname.startsWith("/roles/") ? <RoleInspectionDialog id={active} /> : null;
}
