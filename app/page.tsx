"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import * as Tabs from "@radix-ui/react-tabs";
import { useRouter } from "next/navigation";
import { ArrowRight, DoorOpen, Minus, Plus, UsersRound } from "lucide-react";
import { Brand } from "@/components/SeatTable";
import { api, hostKey, safeGet, safeSet } from "@/lib/client";
import { MAX_PLAYERS } from "@/lib/roles";

export default function Home() {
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

  useEffect(() => {
    setLastHost(safeGet("masoi:lastHost"));
    const saved = safeGet("masoi:name") ?? "";
    setName(saved);
    setSavedName(saved);
  }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setCreateError("");
    try {
      const r = await api<{ code: string; hostToken: string }>("POST", "", { action: "create", seatCount: seats });
      safeSet(hostKey(r.code), r.hostToken);
      safeSet("masoi:lastHost", r.code);
      router.push(`/host/${r.code}`);
    } catch (error) {
      setCreateError((error as Error).message);
      setBusy(false);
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
    <section className="home" aria-labelledby="home-title">
      <Brand />
      <div className="home-hero">
        <div className="home-art">
          <div className="home-intro">
            <h1 id="home-title">Ma Sói</h1>
            <p>Suy luận quanh bàn. Chia vai trên điện thoại.</p>
          </div>
        </div>
        <div className="home-content paper">
          <Tabs.Root value={tab} onValueChange={setTab}>
            <Tabs.List className="entry-tabs" aria-label="Cách vào bàn">
              <Tabs.Trigger value="player"><DoorOpen size={18} aria-hidden /> Người chơi</Tabs.Trigger>
              <Tabs.Trigger value="host"><UsersRound size={18} aria-hidden /> Quản trò</Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content value="player">
              <form className="home-action" onSubmit={join}>
                <h2>Vào phòng</h2>
                <p className="muted small">Dùng mã 4 ký tự trên máy quản trò.</p>
                <label htmlFor="join-name">Tên hiển thị</label>
                <div className="entry-name">
                  <input id="join-name" type="text" autoComplete="nickname" maxLength={24} placeholder="Ví dụ: Minh" value={name}
                    aria-invalid={Boolean(nameError)} aria-describedby={nameError ? "name-error" : undefined}
                    onChange={(event) => { setName(event.target.value); setNameError(""); }} />
                  <button type="button" className="btn" onClick={saveName}>Đặt tên</button>
                </div>
                {nameError && <div className="error" id="name-error" role="alert">{nameError}</div>}
                {savedName && name === savedName && <p className="small muted" role="status">Vào phòng với tên {savedName}.</p>}
                <label htmlFor="room-code">Mã phòng</label>
                <input id="room-code" type="text" className="code-input" autoCapitalize="characters" autoComplete="off" spellCheck={false}
                  placeholder="4 ký tự" value={code} aria-invalid={Boolean(joinError)} aria-describedby={joinError ? "join-error" : undefined}
                  onChange={(event) => {
                    setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4));
                    setJoinError("");
                  }} />
                {joinError && <div className="error" id="join-error" role="alert">{joinError}</div>}
                <button className="btn primary block home-primary">Vào phòng <ArrowRight size={18} aria-hidden /></button>
              </form>
            </Tabs.Content>
            <Tabs.Content value="host">
              <form className="home-action" onSubmit={create}>
                <h2>Tạo bàn chơi</h2>
                <p className="muted small">Chọn số ghế rồi gửi mã hoặc QR cho cả bàn.</p>
                <div className="row between entry-seats">
                  <span id="seats-label">Số ghế</span>
                  <div className="stepper" role="group" aria-labelledby="seats-label">
                    <button type="button" aria-label="Giảm số ghế" disabled={seats <= 3} onClick={() => setSeats(seats - 1)}><Minus size={16} /></button>
                    <output aria-live="polite">{seats}</output>
                    <button type="button" aria-label="Tăng số ghế" disabled={seats >= MAX_PLAYERS} onClick={() => setSeats(seats + 1)}><Plus size={16} /></button>
                  </div>
                </div>
                {createError && <div className="error" role="alert">{createError}</div>}
                <button className="btn primary block home-primary" disabled={busy}>
                  {busy ? "Đang tạo phòng…" : "Tạo phòng"} <ArrowRight size={18} aria-hidden />
                </button>
                {lastHost && <Link className="btn ghost block" href={`/host/${lastHost}`}>Mở lại phòng {lastHost}</Link>}
              </form>
            </Tabs.Content>
          </Tabs.Root>
        </div>
      </div>
    </section>
  );
}
