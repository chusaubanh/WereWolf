"use client";
import { LanguageSwitch, useTranslate } from "@/components/Language";

import Link from "next/link";
import type { ReactNode } from "react";

export interface SeatView {
  label?: string;
  icon?: string;
  taken?: boolean;
  mine?: boolean;
  dead?: boolean;
}

export function SeatTable({
  count, view, onSeat, disabled, center,
}: {
  count: number;
  view: (seat: number) => SeatView;
  onSeat?: (seat: number) => void;
  disabled?: (seat: number) => boolean;
  center?: ReactNode;
}) {
  const t = useTranslate();
  return (
    <div className="table">
      {center && <div className="felt">{center}</div>}
      <ol className="seat-grid" aria-label={t("Sơ đồ ghế theo chiều kim đồng hồ")}>
        {Array.from({ length: count }, (_, i) => {
          const seat = i + 1;
          const { label, icon, taken, mine, dead } = view(seat);
          const className = ["seat", taken && "taken", mine && "mine", dead && "dead"].filter(Boolean).join(" ");
          const title = t(`Ghế ${seat} · ${label ?? t("Trống")}${mine ? t(" · Bạn") : ""}${dead ? t(" · Đã chết") : ""}`);
          const content = <><span className="seat-number">{seat}{icon && <span aria-hidden="true">{icon}</span>}</span>
            <span className="seat-name">{mine ? t("Bạn") : label ?? t("Trống")}</span></>;
          return (
            <li key={seat}>
              {onSeat ? (
                <button type="button" className={className} onClick={() => onSeat(seat)} disabled={disabled?.(seat)}
                  aria-label={title} aria-pressed={mine || undefined}>{content}</button>
              ) : <div className={className} title={title}>{content}</div>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function BrandLink({ title, href = "/", logoOnly = false }: { title?: string; href?: string; logoOnly?: boolean }) {
  const t = useTranslate();
  return (
    <Link href={href} className="brand" aria-label={t("Ma Sói, trang chủ")}>
      <img className="brand-mark" src="/icon.svg" width={logoOnly ? 58 : 35} height={logoOnly ? 58 : 35} alt="" />
      {!logoOnly && <span>{title ?? t("Ma Sói")}</span>}
    </Link>
  );
}

export function Brand({ sub, title, accessory }: { sub?: string; title?: string; accessory?: ReactNode }) {
  const t = useTranslate();
  return (
    <header className="app-header">
      <BrandLink title={title} />
      <div className="brand-tools">
        {sub !== "" && <p className="brand-context">{sub ?? t("Sổ tay quản trò")}</p>}
        {accessory}
        <LanguageSwitch />
      </div>
    </header>
  );
}
