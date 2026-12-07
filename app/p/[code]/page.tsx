"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyRound, MoonStar } from "lucide-react";
import { useParams } from "next/navigation";
import { Brand, SeatTable } from "@/components/SeatTable";
import { GuidedPlayer } from "@/components/GuidedRoom";
import type { GuidedView } from "@/lib/guided";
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
}

export default function PlayerPage() {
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
      setSt(s);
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
  usePoll(load, interval);

  async function pick(seat: number) {
    if (!name.trim()) return setErr("Nhập tên trước rồi chọn ghế nhé.");
    setBusy(true);
    setErr("");
    safeSet("masoi:name", name.trim());
    try {
      await api("POST", token, { action: "seat", code, seat, name });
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
      await api("POST", token, { action: "leave", code });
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
    <Brand sub={`Phòng ${code}`} />
    <form className="card stack guided-field paper" onSubmit={(event) => {
      event.preventDefault();
      const clean = name.trim();
      if (!clean) return setErr("Nhập tên để mọi người nhận ra bạn.");
      safeSet("masoi:name", clean);
      setName(clean);
      setErr("");
      setNamed(true);
    }}>
      <h1>Đặt tên</h1>
      <label htmlFor="qr-name">Tên hiển thị</label>
      <input id="qr-name" type="text" autoComplete="nickname" value={name} maxLength={24} placeholder="Ví dụ: Minh"
        onChange={(event) => setName(event.target.value)} />
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn primary block">Đặt tên và vào phòng</button>
    </form>
  </div>;

  if (fatal)
    return (
      <>
        <Brand sub={`Phòng ${code}`} />
        <div className="error">{fatal}</div>
        <p />
        <a className="btn block" href="/">Về trang chủ</a>
      </>
    );
  if (!st) return <><Brand sub={`Phòng ${code}`} /><div className="card stack" role="status">
    {loadError ? <><div className="error">{loadError}</div><button className="btn" onClick={() => void load()}>Thử tải lại</button></> : "Đang vào phòng…"}
  </div></>;

  const dealt = st.status === "dealt";

  return (
    <div className="player-view">
      <Brand sub={`Phòng ${code}${st.myName ? ` · ${st.myName}` : ""}`} />

      {loadError && <div className="warn notice" role="status">Mất kết nối với phòng. Đang thử kết nối lại…</div>}
      {dealt && st.guided && <GuidedPlayer view={st.guided} seats={st.seats} mySeat={st.mySeat} answer={answer} />}
      {dealt && err && <div className="error notice" role="alert">{err}</div>}
      {dealt && st.myRole && (!st.guided || st.guided.stage === "ready") && <RoleCard key={`${code}-${st.gameNo}-${st.myRole}`} role={st.myRole} seat={st.mySeat!} gameNo={st.gameNo} />}

      {dealt && !st.myRole && !st.guided && (
        <div className="card center">
          <h1>Ván đang diễn ra</h1>
          <p className="muted">Bạn chưa có ghế trong ván này. Chờ quản trò mở ván mới nhé.</p>
        </div>
      )}

      {!dealt && (
        <div className="card stack player-lobby">
          <h1>Chọn ghế quanh bàn</h1>
          <label htmlFor="nm">Tên của bạn</label>
          <input id="nm" type="text" autoComplete="nickname" value={name} maxLength={24} placeholder="Ví dụ: Minh"
            onChange={(e) => setName(e.target.value)} />
          {err && <div className="error" role="alert">{err}</div>}
          <div role="status">
            {st.mySeat != null
              ? <div className="ok">Bạn ở <b>ghế {st.mySeat}</b>. Chạm ghế trống để đổi chỗ.</div>
              : <p className="small muted">Nhập tên rồi chọn một ghế trống.</p>}
          </div>
          <SeatTable count={st.seatCount}
            view={(seat) => ({ label: st.seats[String(seat)], taken: Boolean(st.seats[String(seat)]), mine: st.mySeat === seat })}
            onSeat={pick}
            disabled={(seat) => busy || (Boolean(st.seats[String(seat)]) && st.mySeat !== seat)}
            center={<><b>{Object.keys(st.seats).length}/{st.seatCount}</b><span>người đã ngồi</span></>}
          />
          {st.mySeat != null && <button className="btn ghost block" onClick={leave} disabled={busy}>Rời ghế</button>}
        </div>
      )}
    </div>
  );
}

function RoleCard({ role, seat, gameNo }: { role: RoleId; seat: number; gameNo: number }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  const r = ROLES[role];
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
      <h1>Thẻ vai của bạn</h1>
      <p className="muted small">Ghế {seat} · Ván {gameNo}</p>
      <button type="button" className={`rolecard ${r.team}`}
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
        aria-label={open ? `Vai của bạn: ${r.name}. ${TEAM_LABEL[r.team]}. ${r.short}` : "Bấm giữ để xem vai"}
      >
        {open ? (
          <span className="front">
            <span className="icon" aria-hidden="true">{r.icon}</span>
            <span className="name">{r.name}</span>
            <span className={`team ${r.team}`}>{TEAM_LABEL[r.team]}</span>
            <span className="small">{r.short}</span>
          </span>
        ) : (
          <span className="back">
            <MoonStar className="card-moon" aria-hidden="true" />
            <b>Bấm giữ để xem vai</b>
            <span className="small muted">Thả tay để úp thẻ</span>
          </span>
        )}
      </button>
      <p className="small muted role-help">
        <KeyRound size={16} aria-hidden="true" />
        {seen ? "Úp máy xuống và chờ quản trò gọi." : "Che màn hình khi xem thẻ. Có thể giữ phím Space hoặc Enter."}
      </p>
    </section>
  );
}
