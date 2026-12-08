"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Moon, Sun, Trophy, Wifi, WifiOff } from "lucide-react";
import { ForgedFrame } from "@/components/ForgedBrand";
import { LanguageSwitch, useTranslate } from "@/components/Language";
import type { HudConnection, PublicHudState } from "@/lib/hud";

export function GameShell({
  hud,
  className = "",
  children,
}: {
  hud: PublicHudState;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`game-shell ${className}`.trim()}
      data-phase={hud.phase}
      data-life={hud.myStatus ?? undefined}
    >
      {children}
    </div>
  );
}

export function GameHud({
  code,
  role,
  hud,
  connection = "connected",
  playerName,
  syncLabel,
}: {
  code: string;
  role: "host" | "player";
  hud: PublicHudState;
  connection?: HudConnection;
  playerName?: string | null;
  syncLabel?: string;
}) {
  const t = useTranslate();
  const router = useRouter();
  const inProgress = hud.phase === "night" || hud.phase === "day";

  function handleExit() {
    if (
      inProgress &&
      !confirm(
        role === "host"
          ? t("Thoát về trang chủ? Ván chơi vẫn được giữ nguyên trên máy chủ.")
          : t("Thoát về trang chủ? Ghế và thẻ vai của bạn vẫn được giữ."),
      )
    ) {
      return;
    }
    router.push("/");
  }

  return (
    <header className="game-hud forged-header">
      <div className="game-hud-bar">
        <ForgedFrame />
        <div className="game-hud-brand">
          <img src="/brand/werewolf-sigil.svg" alt="" width={32} height={32} />
          <span className="game-hud-code" aria-label={t(`Phòng ${code}`)}>
            {code}
          </span>
          {role === "host" ? (
            <span className="tag game-hud-role">{t("Quản trò")}</span>
          ) : (
            playerName && <span className="small muted game-hud-name">{playerName}</span>
          )}
        </div>

        <div className="game-hud-status">
          <PhaseIndicator hud={hud} />
          {role === "player" && hud.myStatus && <LifeStatus status={hud.myStatus} />}
          {role === "host" && hud.phase !== "lobby" && hud.aliveCount != null && hud.deadCount != null && (
            <span className="tag" aria-label={t(`${hud.aliveCount} sống, ${hud.deadCount} chết`)}>
              {hud.aliveCount} {t("sống")} · {hud.deadCount} {t("chết")}
            </span>
          )}
          <ConnectionStatus connection={connection} label={syncLabel} />
        </div>

        <div className="game-hud-actions">
          <LanguageSwitch />
          <button
            type="button"
            className="btn ghost sm game-hud-exit"
            onClick={handleExit}
            aria-label={t("Thoát về trang chủ")}
          >
            <LogOut size={16} aria-hidden="true" />
            <span className="game-hud-exit-text">{t("Thoát")}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

export function PhaseIndicator({ hud }: { hud: PublicHudState }) {
  const t = useTranslate();
  if (hud.phase === "lobby") {
    return <span className="tag">{t("Sảnh chờ")}</span>;
  }
  if (hud.phase === "finished") {
    return (
      <span className="tag game-phase-badge" data-phase="finished">
        <Trophy size={14} aria-hidden="true" /> {t("Ván chơi kết thúc")}
      </span>
    );
  }
  const n = hud.round ?? 1;
  return (
    <span className="tag game-phase-badge" data-phase={hud.phase}>
      {hud.phase === "night" ? (
        <>
          <Moon size={14} aria-hidden="true" /> {t(`Đêm thứ ${n}`)}
        </>
      ) : (
        <>
          <Sun size={14} aria-hidden="true" /> {t(`Ngày thứ ${n}`)}
        </>
      )}
    </span>
  );
}

export function LifeStatus({ status }: { status: "alive" | "dead" }) {
  const t = useTranslate();
  return (
    <span className="tag game-life-badge" data-life={status}>
      {status === "dead" ? t("Đã tử vong") : t("Còn sống")}
    </span>
  );
}

export function ConnectionStatus({
  connection,
  label,
}: {
  connection: HudConnection;
  label?: string;
}) {
  const t = useTranslate();
  if (connection === "connected" && !label) {
    return (
      <span className="game-conn" data-conn="connected" title={t("Đã đồng bộ")}>
        <Wifi size={14} aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="tag game-conn" data-conn={connection} role="status">
      {connection === "connected" ? (
        <Wifi size={14} aria-hidden="true" />
      ) : (
        <WifiOff size={14} aria-hidden="true" />
      )}{" "}
      {label ?? (connection === "reconnecting" ? t("Đang kết nối lại") : t("Mất kết nối"))}
    </span>
  );
}
