"use client";
import { useTranslate } from "@/components/Language";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyRound } from "lucide-react";
import { useParams } from "next/navigation";
import { SeatTable } from "@/components/SeatTable";
import { SiteNav } from "@/components/SiteNav";
import { GuidedPlayer } from "@/components/GuidedRoom";
import { GameHud, GameShell } from "@/components/GameHud";
import { FinishedGame } from "@/components/FinishedGame";
import type { FinishedGameSnapshot } from "@/lib/recap";
import type { GuidedView } from "@/lib/guided";
import { shouldAcceptPublicSnapshot, toPlayerHudState } from "@/lib/hud";
import type { PublicAnnouncement, PublicGameState } from "@/lib/manual";
import { api, deviceToken, safeGet, safeSet, usePoll } from "@/lib/client";
import { ROLES, TEAM_LABEL, type RoleId } from "@/lib/roles";

interface PlayerState {
  status: "lobby" | "dealt";
  seatCount: number;
  gameNo: number;
  seats: Record<string, string>;
  mySeat: number | null;
  myName: string | null;
  myRole: RoleId | null;
  guided?: GuidedView;
  publicState?: PublicGameState | null;
  finished?: FinishedGameSnapshot;
  realtimeUrl?: string;
}

export default function PlayerPage() {
  const t = useTranslate();
  const code = String(useParams<{ code: string }>().code).toUpperCase();
  const [token, setToken] = useState("");
  const [st, setSt] = useState<PlayerState | null>(null);
  const [name, setName] = useState("");
  const [named, setNamed] = useState<boolean | null>(null);
  const [err, setErr] = useState("");
  const [fatal, setFatal] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const request = useRef(0);

  useEffect(() => {
    setToken(deviceToken());
    const saved = safeGet("masoi:name")?.trim() ?? "";
    setName(saved);
    setNamed(Boolean(saved));
  }, []);

  const load = useCallback(async () => {
    if (!token || !named) return;
    const id = ++request.current;
    try {
      const s = await api<PlayerState>("GET", token, undefined, `?code=${code}`);
      if (id !== request.current) return;
      setSt((prev) => (shouldAcceptPublicSnapshot(prev, s) ? s : prev));
      setLoadError("");
      setFatal("");
    } catch (e) {
      if (id !== request.current) return;
      const m = (e as Error).message;
      if (m.includes("Không tìm thấy") || m.includes("Mã phòng gồm")) setFatal(m);
      else setLoadError(m);
    }
  }, [token, code, named]);

  useEffect(() => {
    load();
  }, [load]);

  const interval = !token || !named || fatal ? null
    : st?.guided && st.guided.stage !== "finished" ? 1500 : st?.status === "dealt" ? 15000 : 2000;
  usePoll(load, interval, st?.guided, interval == null ? undefined : st?.realtimeUrl);

  async function pick(seat: number) {
    if (!name.trim()) return setErr("Nhập tên trước rồi chọn ghế nhé.");
    setBusy(true);
    setErr("");
    safeSet("masoi:name", name.trim());
    try {
      await api("POST", token, { action: "seat", code, gameNo: st?.gameNo, seat, name });
      await load();
    } catch (e) {
      setErr((e as Error).message);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    setBusy(true);
    setErr("");
    try {
      await api("POST", token, { action: "leave", code, gameNo: st?.gameNo });
      await load();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function answer(turn: number, targets: number[], save: boolean) {
    if (!st) return false;
    setErr("");
    try {
      await api("POST", token, { action: "guidedAnswer", code, gameNo: st.gameNo, turn, targets, save });
      await load();
      return true;
    } catch (error) {
      setErr((error as Error).message);
      await load();
      return false;
    }
  }

  if (named === false) return <div className="player-view">
    <SiteNav roomContext={t(`Phòng ${code}`)} />
    <form className="card stack guided-field paper" onSubmit={(event) => {
      event.preventDefault();
      const clean = name.trim();
      if (!clean) return setErr("Nhập tên để mọi người nhận ra bạn.");
      safeSet("masoi:name", clean);
      setName(clean);
      setErr("");
      setNamed(true);
    }}>
      <h1>{t("Đặt tên")}</h1>
      <label htmlFor="qr-name">{t("Tên hiển thị")}</label>
      <input id="qr-name" type="text" autoComplete="nickname" value={name} maxLength={24} placeholder={t("Ví dụ: Minh")}
        onChange={(event) => setName(event.target.value)} />
      {err && <p className="error" role="alert">{t(err)}</p>}
      <button className="btn primary block">{t("Đặt tên và vào phòng")}</button>
    </form>
  </div>;

  if (fatal)
    return (
      <>
        <SiteNav roomContext={t(`Phòng ${code}`)} />
        <div className="error">{t(fatal)}</div>
        <p />
        <a className="btn block" href="/">{t("Về trang chủ")}</a>
      </>
    );
  if (!st) return <><SiteNav roomContext={t(`Phòng ${code}`)} /><div className="card stack" role="status">
    {loadError ? <><div className="error">{t(loadError)}</div><button className="btn" onClick={() => void load()}>{t("Thử tải lại")}</button></> : t("Đang vào phòng…")}
  </div></>;

  const dealt = st.status === "dealt";
  const ended = dealt && st.publicState?.status === "finished";
  const recap = ended && st.publicState && st.finished?.gameNo === st.gameNo
    && st.finished.publicRevision === st.publicState.publicRevision ? st.finished : null;
  const playerHud = toPlayerHudState({
    status: st.status,
    gameNo: st.gameNo,
    mySeat: st.mySeat,
    publicState: st.publicState,
    guided: st.guided,
  });

  return (
    <GameShell hud={playerHud} className="player-view">
      <GameHud
        code={code}
        role="player"
        hud={playerHud}
        connection={loadError ? "reconnecting" : "connected"}
        playerName={st.myName}
      />

      {loadError && <div className="warn notice" role="status">{t("Mất kết nối với phòng. Đang thử kết nối lại…")}</div>}
      {dealt && st.guided && <GuidedPlayer view={st.guided} seats={st.seats} mySeat={st.mySeat} answer={answer} />}
      {dealt && err && <div className="error notice" role="alert">{t(err)}</div>}
      {recap && <FinishedGame key={recap.gameNo} snapshot={recap} />}
      {ended && !recap && (
        <section className="card stack">
          <h1>{t("Ván chơi kết thúc")}</h1>
          {st.mySeat !== null && <button type="button" className="btn" onClick={() => void load()}>{t("Thử tải lại")}</button>}
        </section>
      )}
      {!ended && dealt && st.myRole && st.mySeat != null && (
        st.guided && st.guided.stage !== "ready" ? (
          <details className="card">
            <summary>{t("Xem lại thẻ vai")}</summary>
            <RoleCard key={`${code}-${st.gameNo}-${st.myRole}`} role={st.myRole} seat={st.mySeat} gameNo={st.gameNo} />
          </details>
        ) : (
          <div className="stack" style={st.publicState?.deadSeats.includes(st.mySeat) ? { filter: "saturate(0.5)", opacity: 0.88 } : undefined}>
            {!st.guided && st.publicState && (
              <MortalStatusBanner pub={st.publicState} mySeat={st.mySeat} seats={st.seats} />
            )}
            <RoleCard key={`${code}-${st.gameNo}-${st.myRole}`} role={st.myRole} seat={st.mySeat} gameNo={st.gameNo} />
          </div>
        )
      )}

      {!ended && dealt && !st.myRole && !st.guided && (
        <div className="card center">
          <h1>{t("Ván đang diễn ra")}</h1>
          <p className="muted">{t("Bạn chưa có ghế trong ván này. Chờ quản trò mở ván mới nhé.")}</p>
        </div>
      )}

      {!dealt && (
        <div className="card stack player-lobby">
          <h1>{t("Chọn ghế quanh bàn")}</h1>
          <label htmlFor="nm">{t("Tên của bạn")}</label>
          <input id="nm" type="text" autoComplete="nickname" value={name} maxLength={24} placeholder={t("Ví dụ: Minh")}
            onChange={(e) => setName(e.target.value)} />
          {err && <div className="error" role="alert">{t(err)}</div>}
          <div role="status">
            {st.mySeat != null
              ? <div className="ok">{t("Bạn ở") + " "}<b>{t("ghế") + " "}{st.mySeat}</b>{t(". Chạm ghế trống để đổi chỗ.")}</div>
              : <p className="small muted">{t("Nhập tên rồi chọn một ghế trống.")}</p>}
          </div>
          <SeatTable count={st.seatCount}
            view={(seat) => ({ label: st.seats[String(seat)], taken: Boolean(st.seats[String(seat)]), mine: st.mySeat === seat })}
            onSeat={pick}
            disabled={(seat) => busy || (Boolean(st.seats[String(seat)]) && st.mySeat !== seat)}
            center={<><b>{Object.keys(st.seats).length}/{st.seatCount}</b><span>{t("người đã ngồi")}</span></>}
          />
          {st.mySeat != null && <button className="btn ghost block" onClick={leave} disabled={busy}>{t("Rời ghế")}</button>}
        </div>
      )}
    </GameShell>
  );
}

function MortalStatusBanner({ pub, mySeat, seats }: { pub: PublicGameState; mySeat: number; seats: Record<string, string> }) {
  const t = useTranslate();
  const isDead = pub.deadSeats.includes(mySeat);
  const labelSeat = (s: number) => `${s} (${seats[String(s)] ?? `Ghế ${s}`})`;
  const phaseText = pub.phase.kind === "night" ? t(`Đêm ${pub.phase.n}`) : t(`Ngày ${pub.phase.n}`);
  const msg = formatPublicAnnouncement(pub.announcement, labelSeat, t);

  return (
    <section className="card stack" style={{ gap: 8 }} aria-live="polite">
      <div className="row between">
        <span className="tag">{phaseText}</span>
        <span className="tag" data-status={isDead ? "dead" : "alive"}>
          {isDead ? t("Đã tử vong") : t("Còn sống")}
        </span>
      </div>
      {pub.phase.kind === "night" && pub.status === "playing" && (
        <p className="small muted">{t("Đang trong ban đêm. Giữ im lặng và lắng nghe quản trò.")}</p>
      )}
      {msg && <p className="small">{msg}</p>}
    </section>
  );
}

function formatPublicAnnouncement(
  ann: PublicAnnouncement | null,
  labelSeat: (s: number) => string,
  t: (text: string) => string,
): string | null {
  if (!ann) return null;
  switch (ann.kind) {
    case "win":
      return t(ann.winner);
    case "deaths":
      return `${t("Đã tử vong")}: ${ann.deadSeats.map(labelSeat).join(", ")}`;
    case "night": {
      const base = ann.deadSeats.length === 0
        ? t("Đêm qua bình yên, không ai chết.")
        : `${t("Đêm qua tử vong")}: ${ann.deadSeats.map(labelSeat).join(", ")}`;
      if (ann.bearGrowl === true) return `${base} · ${t("🐻 Con gấu GẦM!")}`;
      if (ann.bearGrowl === false) return `${base} · ${t("🐻 Con gấu im lặng.")}`;
      return base;
    }
  }
}

function RoleCard({ role, seat, gameNo }: { role: RoleId; seat: number; gameNo: number }) {
  const t = useTranslate();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  const r = ROLES[role];
  const art = `/roles/${role}.webp`;
  useEffect(() => {
    const portrait = new window.Image();
    portrait.src = art;
  }, [art]);
  useEffect(() => {
    const hide = () => setOpen(false);
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  const show = () => {
    setOpen(true);
    setSeen(true);
  };
  const hide = () => setOpen(false);

  return (
    <section className="card center role-panel">
      <h1>{t("Thẻ vai của bạn")}</h1>
      <p className="muted small">{t("Ghế") + " "}{seat}{" " + t("· Ván") + " "}{gameNo}</p>
      <button type="button" className="rolecard" data-face={open ? "front" : "back"} data-team={open ? r.team : undefined}
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          show();
        }}
        onPointerUp={hide}
        onPointerCancel={hide}
        onLostPointerCapture={hide}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if (event.key === "Escape") hide();
          if (event.key !== " " && event.key !== "Enter") return;
          event.preventDefault();
          if (!event.repeat) show();
        }}
        onKeyUp={(event) => {
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            hide();
          }
        }}
        onBlur={hide}
        aria-label={open ? t(`Vai của bạn: ${t(r.name)}. ${t(TEAM_LABEL[r.team])}. ${t(r.short)}`) : t("Bấm giữ để xem vai")}
      >
        {open ? (
          <span className="role-face">
            <img className="role-art" src={art} width={510} height={340} alt="" draggable={false} />
            <span className="role-caption">
              <span className={`role-team team ${r.team}`}>{t(TEAM_LABEL[r.team])}</span>
              <span className="role-title">{t(r.name)}</span>
              <span className="role-rule">{t(r.short)}</span>
            </span>
          </span>
        ) : (
          <span className="role-face">
            <img className="role-art" src="/roles/back.webp" width={510} height={340} alt="" draggable={false} />
            <span className="role-caption">
              <strong className="role-title">{t("Bấm giữ để xem vai")}</strong>
              <span className="role-rule muted">{t("Thả tay để úp thẻ")}</span>
            </span>
          </span>
        )}
      </button>
      <p className="small muted role-help">
        <KeyRound size={16} aria-hidden="true" />
        {seen ? t("Úp máy xuống và chờ quản trò gọi.") : t("Che màn hình khi xem thẻ. Có thể giữ phím Space hoặc Enter.")}
      </p>
    </section>
  );
}
