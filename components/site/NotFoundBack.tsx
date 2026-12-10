"use client";

import Link from "next/link";
import { useTranslate } from "@/components/Language";

export function NotFoundBack({ href, title, back }: { href: string; title: string; back: string }) {
  const t = useTranslate();
  return <article className="info-page pub-missing">
    <h1>{t(title)}</h1>
    <p>{t("Đường dẫn này không có trong thư viện của WereWolf.")}</p>
    <Link className="btn primary" href={href}>{t(back)}</Link>
  </article>;
}
