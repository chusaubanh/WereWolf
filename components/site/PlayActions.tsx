"use client";

import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { useTranslate } from "@/components/Language";

export function PlayActions({ className }: { className: "home-actions" | "info-actions" }) {
  const t = useTranslate();
  return (
    <div className={className}>
      <Link className="btn primary" href="/play#host" scroll={false}><Plus size={19} aria-hidden="true" /> {t("Tạo phòng")}</Link>
      <Link className="btn" href="/play">{t("Tham gia phòng")} <ArrowRight size={19} aria-hidden="true" /></Link>
    </div>
  );
}
