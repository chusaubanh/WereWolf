"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Link2, X } from "lucide-react";
import { LanguageSwitch, useTranslate } from "@/components/Language";
import { useInspection } from "@/components/Inspection";
import { RoleView } from "@/components/RoleDetail";
import { type RoleId } from "@/lib/roles";

const FOCUSABLE = 'a[href], button:not(:disabled), input, select, textarea, [tabindex]:not([tabindex="-1"])';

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
  const { session } = useInspection();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const closing = useRef(false);
  const sourcePath = session ? new URL(session.sourceHref, location.origin).pathname : null;
  const [copied, setCopied] = useState<"" | "ok" | "fail">("");

  useScrollLock(sourcePath);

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
        (card ?? document.querySelector<HTMLElement>("main h1, h1"))?.focus({ preventScroll: true });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opened once per mount; session only matters at unmount
  }, []);

  // Back only when this session pushed the entry; otherwise there is nothing safe to go back to.
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    if (session) router.back(); else router.push("/features", { scroll: false });
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== "Tab") return;
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  const fullPage = `/roles/${id}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(new URL(fullPage, location.origin).href); setCopied("ok"); }
    catch { setCopied("fail"); }
  };

  return (
    <dialog ref={dialog} className="card-inspect" aria-labelledby="ci-title"
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
      onKeyDown={onKeyDown}>
      <header className="ci-head">
        <span className="ci-count" />
        <LanguageSwitch />
        <button ref={closeButton} type="button" className="ci-close" onClick={close} aria-label={t("Đóng")}><X size={22} aria-hidden="true" /></button>
      </header>
      <RoleView id={id} variant="modal" footer={
        <div className="ci-links">
          <a className="btn" href={fullPage}>{t("Mở trang đầy đủ")} <ExternalLink size={17} aria-hidden="true" /></a>
          <button type="button" className="btn" onClick={copy}><Link2 size={17} aria-hidden="true" /> {t("Sao chép link")}</button>
          <p className="ci-copy" role="status">{copied === "ok" ? t("Đã sao chép link.") : copied === "fail" ? t("Không sao chép được, hãy dùng liên kết Mở trang đầy đủ.") : ""}</p>
        </div>
      } />
      <footer className="ci-foot" />
    </dialog>
  );
}
