"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LanguageSwitch, useTranslate } from "@/components/Language";
import { BrandLink } from "@/components/SeatTable";
import { WolfHowl } from "@/components/WolfHowl";

const firstLinks = [["/about", "Giới thiệu"], ["/features", "Chức năng"]] as const;
const lastLinks = [["/how-to-play", "Hướng dẫn"], ["/support", "Ủng hộ"]] as const;
export const siteLinks = [...firstLinks, ...lastLinks];

export function SiteNav({ sound = false }: { sound?: boolean }) {
  const t = useTranslate();
  const current = usePathname();
  const renderLinks = (links: ReadonlyArray<readonly [string, string]>) => links.map(([href, label]) => (
    <Link key={href} href={href} className="landing-nav-link" aria-current={current === href ? "page" : undefined}>
      {t(label)}
    </Link>
  ));

  return (
    <header className="landing-header">
      <nav className="landing-nav" aria-label={t("Điều hướng trang chủ")}>
        <div className="landing-nav-start">{renderLinks(firstLinks)}</div>
        <BrandLink title="WereWolf" />
        <div className="landing-nav-end">{renderLinks(lastLinks)}</div>
      </nav>
      {sound && <div className="landing-sound"><WolfHowl /></div>}
      <LanguageSwitch />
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
