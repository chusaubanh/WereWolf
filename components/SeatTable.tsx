"use client";

import Link from "next/link";
import { MoonStar } from "lucide-react";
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
  return (
    <div className="table">
      {center && <div className="felt">{center}</div>}
      <ol className="seat-grid" aria-label="Sơ đồ ghế theo chiều kim đồng hồ">
        {Array.from({ length: count }, (_, i) => {
          const seat = i + 1;
          const { label, icon, taken, mine, dead } = view(seat);
          const className = ["seat", taken && "taken", mine && "mine", dead && "dead"].filter(Boolean).join(" ");
          const title = `Ghế ${seat} · ${label ?? "Trống"}${mine ? " · Bạn" : ""}${dead ? " · Đã chết" : ""}`;
          const content = <><span className="seat-number">{seat}{icon && <span aria-hidden="true">{icon}</span>}</span>
            <span className="seat-name">{mine ? "Bạn" : label ?? "Trống"}</span></>;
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

export function Brand({ sub }: { sub?: string }) {
  return (
    <header className="app-header">
      <Link href="/" className="brand" aria-label="Ma Sói, trang chủ">
        <span className="brand-mark"><MoonStar size={21} aria-hidden="true" /></span>
        <span>Ma Sói</span>
      </Link>
      <p className="brand-context">{sub ?? "Sổ tay quản trò"}</p>
    </header>
  );
}
