"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import { ForgedBrand, ForgedFrame } from "@/components/ForgedBrand";
import { LanguageSwitch, useTranslate } from "@/components/Language";
import { BrandLink } from "@/components/SeatTable";
import { WolfHowl } from "@/components/WolfHowl";

export const siteLinks = [
  ["/about", "Thế giới"],
  ["/decks", "Bộ bài"],
  ["/features", "Nhân vật"],
  ["/how-to-play", "Hướng dẫn"],
  ["/support", "Ủng hộ"],
] as const;

// Parent-route highlight; /roles/[id] belongs to the Characters tab.
const isActive = (path: string, href: string) => {
  const at = path.startsWith("/roles") ? "/features" : path;
  return at === href || at.startsWith(href + "/");
};

export function SiteNav({ sound = false, roomContext }: { sound?: boolean; roomContext?: string }) {
  const t = useTranslate();
  const current = usePathname();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <header className="landing-header forged-header" data-room={roomContext ? "" : undefined}>
      <nav className="landing-nav" aria-label={t("Điều hướng trang chủ")}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !open || !toggle.current?.getClientRects().length) return;
          event.stopPropagation();
          setOpen(false);
          toggle.current.focus();
        }}>
        <ForgedFrame />
        <ForgedBrand current={current === "/"} onClick={() => setOpen(false)} />
        <button ref={toggle} className="landing-nav-toggle" type="button" aria-controls={panelId}
          aria-expanded={open} aria-label={t(open ? "Đóng menu" : "Mở menu")}
          onClick={() => setOpen(!open)}>
          {open ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
        </button>
        <div id={panelId} className="landing-nav-panel" data-open={open}>
          <div className="landing-nav-links">
            {siteLinks.map(([href, label]) => (
              <Link key={href} href={href} className="landing-nav-link"
                aria-current={isActive(current, href) ? "page" : undefined} onClick={() => setOpen(false)}>
                {t(label)}
              </Link>
            ))}
          </div>
          <div className="landing-nav-tools">
            {sound && <div className="landing-sound"><WolfHowl /></div>}
            <LanguageSwitch />
          </div>
        </div>
        <Link className="landing-nav-play" href="/play" aria-current={current === "/play" ? "page" : undefined}
          onClick={() => setOpen(false)}>
          {t("Chơi ngay")} <ArrowRight size={16} aria-hidden="true" />
        </Link>
        {roomContext && <p className="landing-nav-context">{roomContext}</p>}
      </nav>
    </header>
  );
}

export function SiteFooter() {
  const t = useTranslate();
  return (
    <footer className="site-footer">
      <BrandLink title="WereWolf" />
      <nav aria-label={t("Điều hướng cuối trang")}>
        {siteLinks.map(([href, label]) => <Link key={href} href={href}>{t(label)}</Link>)}
      </nav>
    </footer>
  );
}
