"use client";
import "../entry.css";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import * as Tabs from "@radix-ui/react-tabs";
import { useRouter } from "next/navigation";
import { ArrowRight, DoorOpen, Minus, Plus, UsersRound } from "lucide-react";
import { SiteNav } from "@/components/SiteNav";
import { HeroWordmark } from "@/components/HeroWordmark";
import { useTranslate } from "@/components/Language";
import { api, ApiError, hostKey, readHostStorage, safeGet, safeSet, writeHostStorage } from "@/lib/client";
import { MAX_PLAYERS } from "@/lib/roles";
import { RecoveryCodePanel } from "@/components/RecoveryPanel";
import { RecoverHost } from "@/components/RecoverHost";

export default function PlayPage() {
  const t = useTranslate();
  const router = useRouter();
  const [seats, setSeats] = useState(10);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [savedName, setSavedName] = useState("");
  const [nameError, setNameError] = useState("");
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState("");
  const [joinError, setJoinError] = useState("");
  const [tab, setTab] = useState("player");
  const [lastHost, setLastHost] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ room: string; code: string } | null>(null);
  const [recoverOpen, setRecoverOpen] = useState(false);

  useEffect(() => {
    function syncEntry() {
      const recovering = location.hash === "#recover";
      setTab(recovering || location.hash === "#host" ? "host" : "player");
      setRecoverOpen(recovering);
    }
    syncEntry();
    window.addEventListener("hashchange", syncEntry);
    setLastHost(readHostStorage("masoi:lastHost"));
    const saved = safeGet("masoi:name") ?? "";
    setName(saved);
    setSavedName(saved);
    return () => window.removeEventListener("hashchange", syncEntry);
  }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setCreateError("");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    try {
      const room = await api<{ code: string; hostToken: string; recoveryCode?: string }>("POST", "", { action: "create", seatCount: seats }, "", controller.signal);
      if (!/^[A-Z0-9]{4}$/.test(room.code) || !room.hostToken) {
        throw new ApiError("Máy chủ chưa trả về mã phòng. Hãy thử lại.", 502);
      }
      if (!writeHostStorage(hostKey(room.code), room.hostToken)) {
        throw new ApiError("Trình duyệt đang chặn lưu quyền quản trò. Hãy mở WereWolf trong Chrome hoặc Safari rồi thử lại.", 400);
      }
      writeHostStorage("masoi:lastHost", room.code);
      // The recovery code is shown exactly once, before leaving this page, and kept only in memory.
      if (room.recoveryCode) return setIssued({ room: room.code, code: room.recoveryCode });
      window.location.assign(`/host/${room.code}`);
    } catch (error) {
      setCreateError(
        controller.signal.aborted ? "Máy chủ phản hồi quá chậm. Hãy thử tạo phòng lại."
          : error instanceof ApiError ? error.message : "Không kết nối được để tạo phòng. Kiểm tra mạng rồi thử lại.",
      );
      setBusy(false);
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function saveName() {
    const clean = name.trim();
    if (!clean) {
      setNameError("Nhập tên hiển thị trước.");
      return false;
    }
    safeSet("masoi:name", clean);
    setName(clean);
    setSavedName(clean);
    setNameError("");
    return true;
  }

  function join(event: FormEvent) {
    event.preventDefault();
    if (!saveName()) return;
    if (code.length !== 4) return setJoinError("Nhập đủ 4 ký tự trên màn hình quản trò.");
    router.push(`/p/${code}`);
  }

  return (
    <section className="entry-page" aria-labelledby="home-title">
      <div className="entry-scene" aria-hidden="true" />
      <SiteNav sound />
      <Link className="btn ghost" href="/archive" prefetch={false}>{t("Thư viện ván đã lưu")}</Link>
      <div className="entry-hero">
        <div className="entry-intro" data-enter>
          <HeroWordmark headingId="home-title" />
          <p>{t("Đêm xuống. Đừng tin ai.")}</p>
        </div>
        <div className="entry-content">
          <Tabs.Root value={tab} onValueChange={setTab}>
            <Tabs.List className="entry-tabs" aria-label={t("Cách vào bàn")}>
              <Tabs.Trigger value="player"><DoorOpen size={18} aria-hidden />{" " + t("Người chơi")}</Tabs.Trigger>
              <Tabs.Trigger value="host"><UsersRound size={18} aria-hidden />{" " + t("Quản trò")}</Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content value="player">
              <form className="entry-action" onSubmit={join}>
                <h2>{t("Vào phòng")}</h2>
                <p className="muted small">{t("Dùng mã 4 ký tự trên máy quản trò.")}</p>
                <label htmlFor="join-name">{t("Tên hiển thị")}</label>
                <div className="entry-name">
                  <input id="join-name" type="text" autoComplete="nickname" maxLength={24} placeholder={t("Ví dụ: Minh")} value={name}
                    aria-invalid={Boolean(nameError)} aria-describedby={nameError ? "name-error" : undefined}
                    onChange={(event) => { setName(event.target.value); setNameError(""); }} />
                  <button type="button" className="btn" onClick={saveName}>{t("Đặt tên")}</button>
                </div>
                {nameError && <div className="error" id="name-error" role="alert">{t(nameError)}</div>}
                {savedName && name === savedName && <p className="small muted" role="status">{t("Vào phòng với tên") + " "}{savedName}.</p>}
                <label htmlFor="room-code">{t("Mã phòng")}</label>
                <input id="room-code" type="text" className="code-input" autoCapitalize="characters" autoComplete="off" spellCheck={false}
                  placeholder={t("4 ký tự")} value={code} aria-invalid={Boolean(joinError)} aria-describedby={joinError ? "join-error" : undefined}
                  onChange={(event) => {
                    setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4));
                    setJoinError("");
                  }} />
                {joinError && <div className="error" id="join-error" role="alert">{t(joinError)}</div>}
                <button className="btn primary block entry-primary">{t("Vào phòng") + " "}<ArrowRight size={18} aria-hidden /></button>
              </form>
            </Tabs.Content>
            <Tabs.Content value="host">
              {issued ? <div className="entry-action">
                <RecoveryCodePanel code={issued.code} room={issued.room} title="Phòng đã sẵn sàng. Lưu mã khôi phục"
                  onDone={() => window.location.assign(`/host/${issued.room}`)} />
              </div> : <>
              <form className="entry-action" onSubmit={create}>
                <h2>{t("Tạo bàn chơi")}</h2>
                <p className="muted small">{t("Chọn số ghế rồi gửi mã hoặc QR cho cả bàn.")}</p>
                <div className="row between entry-seats">
                  <span id="seats-label">{t("Số ghế")}</span>
                  <div className="stepper" role="group" aria-labelledby="seats-label">
                    <button type="button" aria-label={t("Giảm số ghế")} disabled={seats <= 3} onClick={() => setSeats(seats - 1)}><Minus size={16} /></button>
                    <output aria-live="polite">{seats}</output>
                    <button type="button" aria-label={t("Tăng số ghế")} disabled={seats >= MAX_PLAYERS} onClick={() => setSeats(seats + 1)}><Plus size={16} /></button>
                  </div>
                </div>
                {createError && <div className="error" role="alert">{t(createError)}</div>}
                <button className="btn primary block entry-primary" disabled={busy}>
                  {busy ? t("Đang tạo phòng…") : t("Tạo phòng")} <ArrowRight size={18} aria-hidden />
                </button>
                {lastHost && <Link className="btn ghost block" href={`/host/${lastHost}`}>{t("Mở lại phòng") + " "}{lastHost}</Link>}
              </form>
              <details className="recovery-entry" open={recoverOpen} onToggle={(event) => setRecoverOpen(event.currentTarget.open)}>
                <summary>{t("Khôi phục quyền quản trò")}</summary>
                <RecoverHost />
              </details>
              </>}
            </Tabs.Content>
          </Tabs.Root>
        </div>
      </div>
    </section>
  );
}
