"use client";

import Link from "next/link";
import { useTranslate } from "@/components/Language";

export function Crumbs({ href, parent, current }: { href: string; parent: string; current: string }) {
  const t = useTranslate();
  return (
    <nav className="pub-crumbs" aria-label={t("Đường dẫn")}>
      <Link href={href}>{parent}</Link><span aria-hidden="true">/</span><span aria-current="page">{current}</span>
    </nav>
  );
}
