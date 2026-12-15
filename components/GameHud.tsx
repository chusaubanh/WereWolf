"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleHelp, LoaderCircle, LogOut, Moon, RefreshCw, ShieldOff, Sun, Trophy, Wifi, WifiOff } from "lucide-react";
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
  save,
}: {
  code: string;
  role: "host" | "player";
  hud: PublicHudState;
  connection?: HudConnection;
  playerName?: string | null;
  syncLabel?: string;
  save?: SaveState;
}) {
  const t = useTranslate();
  const router = useRouter();
  const hudRef = useRef<HTMLElement>(null);
  const inProgress = hud.phase === "night" || hud.phase === "day";

  useEffect(() => {
    if (role !== "host") return;
    const hudElement = hudRef.current;
    const shell = hudElement?.closest<HTMLElement>(".game-shell");
    if (!hudElement || !shell) return;
    const update = () => shell.style.setProperty("--game-hud-height", `${Math.ceil(hudElement.getBoundingClientRect().height)}px`);
    const observer = new ResizeObserver(update);
    observer.observe(hudElement);
    update();
    return () => { observer.disconnect(); shell.style.removeProperty("--game-hud-height"); };
  }, [role]);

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
    <header ref={hudRef} className="game-hud forged-header">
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
          {save && <SaveStatus state={save} />}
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

export type SaveState = "saved" | "saving" | "unknown" | "resync" | "revoked";

// Calm states are an icon with text for screen readers; trouble spells itself out. Both stay live regions so changes are announced once.
export function ConnectionStatus({
  connection,
  label,
}: {
  connection: HudConnection;
  label?: string;
}) {
  const t = useTranslate();
  const calm = connection === "connected" && !label;
  const text = label ?? (connection === "connected" ? t("Đã đồng bộ") : connection === "reconnecting" ? t("Đang kết nối lại") : t("Mất kết nối"));
  return (
    <span className={calm ? "game-conn" : "tag game-conn"} data-conn={connection} role="status" aria-live="polite" title={text}>
      {connection === "connected" ? <Wifi size={14} aria-hidden="true" /> : <WifiOff size={14} aria-hidden="true" />}{" "}
      <span className={calm ? "sr-only" : undefined}>{text}</span>
    </span>
  );
}

const SAVE_TEXT: Record<SaveState, string> = {
  saved: "Đã lưu", saving: "Đang lưu", unknown: "Chưa xác định đã lưu", resync: "Cần đồng bộ lại", revoked: "Mất quyền quản trò",
};
const SAVE_ICON = { saved: Check, saving: LoaderCircle, unknown: CircleHelp, resync: RefreshCw, revoked: ShieldOff };

export function SaveStatus({ state }: { state: SaveState }) {
  const t = useTranslate();
  const Icon = SAVE_ICON[state];
  const calm = state === "saved";
  return (
    <span className={calm ? "game-conn" : "tag game-conn"} data-save={state} role="status" aria-live="polite" title={t(SAVE_TEXT[state])}>
      <Icon size={14} aria-hidden="true" />{" "}
      <span className={calm ? "sr-only" : undefined}>{t(SAVE_TEXT[state])}</span>
    </span>
  );
}
