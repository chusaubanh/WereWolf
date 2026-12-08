"use client";

import Link from "next/link";
import { useTranslate } from "@/components/Language";
import "./forged-nav.css";

export function ForgedFrame() {
  return <div className="forged-frame" aria-hidden="true"><i /><i /><i /><i /></div>;
}

export function ForgedBrand({ current = false, onClick }: { current?: boolean; onClick?: () => void }) {
  const t = useTranslate();
  return (
    <Link className="forged-brand" href="/" aria-label={t("Ma Sói, trang chủ")}
      aria-current={current ? "page" : undefined} onClick={onClick}>
      <img src="/brand/werewolf-sigil.svg" alt="" width={44} height={44} />
      <img src="/brand/werewolf-wordmark.svg" alt="" width={124} height={21} />
    </Link>
  );
}
