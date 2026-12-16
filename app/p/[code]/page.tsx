"use client";
import { winnerText } from "@/lib/translate";
import { useTranslate } from "@/components/Language";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyRound } from "lucide-react";
import { useParams } from "next/navigation";
import { SeatTable } from "@/components/SeatTable";
import { SiteNav } from "@/components/SiteNav";
import { GameHud, GameShell } from "@/components/GameHud";
import { FinishedGame } from "@/components/FinishedGame";
import type { FinishedGameSnapshot } from "@/lib/recap";
import { isPublishedChronicle, type PublishedChronicleV1 } from "@/lib/chronicle";
import { shouldAcceptPublicSnapshot, toPlayerHudState } from "@/lib/hud";
import type { PublicAnnouncement, PublicGameState } from "@/lib/manual";
import { api, ApiError, deviceToken, isAbort, outcomeOf, safeGet, safeSet, usePoll, type PollOutcome, type Realtime } from "@/lib/client";
import { FACTION_LABEL, roleArt, ROLES, type GameFaction, type RoleId } from "@/lib/roles";
import { DECK_COLLECTIONS } from "@/lib/deck-collections";
import type { PublicLobbySettings } from "@/lib/deck";
import { doubleFaceFaction, type DoubleFaceHand, type DoubleFaceRuleset } from "@/lib/double-face";

interface PlayerState {
  status: "lobby" | "dealt";
  seatCount: number;
  gameNo: number;
  seats: Record<string, string>;
  mySeat: number | null;
  myName: string | null;
  myRole: RoleId | null;
  myFaction?: "cupid";
  partner?: { seat: number; role: RoleId };
  ghostClue?: string;
  banished?: true;
  silenced?: true;
  legacyGuided?: true;
  publicState?: PublicGameState | null;
  finished?: FinishedGameSnapshot;
  realtime?: Realtime;
  lobbySettings?: PublicLobbySettings;
  myHand?: DoubleFaceHand;
  publicRoles?: Record<string, RoleId>;
  partnerAbilities?: { seat: number; roles: RoleId[] };
  ruleset?: DoubleFaceRuleset;
}

export default function PlayerPage() {
  const code = String(useParams<{ code: string }>().code).toUpperCase();
  return <PlayerRoom key={code} code={code} />;
}

function PlayerRoom({ code }: { code: string }) {
  const t = useTranslate();
  const [token, setToken] = useState("");
  const [st, setSt] = useState<(PlayerState & { pin?: { seat: number; snapshot: PublishedChronicleV1 } }) | null>(null);
  const [name, setName] = useState("");
  const [named, setNamed] = useState<boolean | null>(null);
  const [err, setErr] = useState("");
  const [fatal, setFatal] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [moving, setMoving] = useState(false);
  const request = useRef(0);

  useEffect(() => {
    setToken(deviceToken());
    const saved = safeGet("masoi:name")?.trim() ?? "";
    setName(saved);
    setNamed(Boolean(saved));
  }, []);

  const load = useCallback(async (signal?: AbortSignal): Promise<PollOutcome> => {
    if (!token || !named) return;
    const id = ++request.current;
    try {
      const s = await api<PlayerState>("GET", token, undefined, `?code=${code}`, signal);
      if (id !== request.current) return;
      setSt((prev) => {
        // A recycled room may restart its game counter. A fresh unseated response revokes the old view.
        if (s.mySeat === null && prev?.mySeat != null) return s;
        if (!shouldAcceptPublicSnapshot(prev, s)) return prev;
        const previous = prev?.pin;
        if (s.mySeat === null) return s;
        if (previous?.seat === s.mySeat && (s.status === "lobby" || s.gameNo > previous.snapshot.gameNo)) {
          return { ...s, pin: previous };
        }
        if (s.status === "dealt" && s.publicState?.status === "finished" &&
          s.finished?.gameNo === s.gameNo && s.finished.publicRevision === s.publicState.publicRevision && isPublishedChronicle(s.finished)) {
          const pin = previous?.snapshot.gameId === s.finished.gameId && previous.snapshot.publicRevision === s.finished.publicRevision
            ? previous : { seat: s.mySeat, snapshot: s.finished };
          return { ...s, pin };
        }
        return s;
      });
      setLoadError("");
      setFatal("");
      return true;
    } catch (e) {
      if (isAbort(e) || id !== request.current) return;
      const m = (e as Error).message;
      if (e instanceof ApiError && (e.status === 404 || m.includes("Mã phòng gồm"))) {
        // The room is gone: whatever private card this screen held goes with it.
        setSt(null);
        setFatal(m);
        return true;
      }
      setLoadError(m);
      return outcomeOf(e);
    }
  }, [token, code, named]);

  useEffect(() => {
    load();
  }, [load]);

  const interval = !token || !named || fatal ? null
    : 2500; // usePoll stretches this to 15 s on its own while the live socket is up
  const sync = usePoll(load, interval, undefined, interval == null ? undefined : st?.realtime, false, `${code}:${token}`);
  const offline = sync.connection === "offline" || sync.connection === "reconnecting";

  async function pick(seat: number) {
    if (!name.trim()) return setErr("Nhập tên trước rồi chọn ghế nhé.");
    setBusy(true);
    setErr("");
    safeSet("masoi:name", name.trim());
    try {
      await api("POST", token, { action: "seat", code, gameNo: st?.gameNo, seat, name });
      await load();
      setMoving(false);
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

  if (named === false) return <div className="player-view">
    <SiteNav roomContext={t(`Phòng ${code}`)} />
    <form className="card stack name-field paper" onSubmit={(event) => {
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
  const recap = st.pin?.snapshot ?? (ended && st.publicState && st.finished?.gameNo === st.gameNo
    && st.finished.publicRevision === st.publicState.publicRevision ? st.finished : null);
  const archived = Boolean(st.pin && (!ended || st.pin.snapshot.gameNo !== st.gameNo));
  const playerHud = toPlayerHudState({
    status: st.status,
    gameNo: st.gameNo,
    mySeat: st.mySeat,
    publicState: st.publicState,
  });

  return (
    <GameShell hud={playerHud} className="player-view">
      <GameHud
        code={code}
        role="player"
        hud={playerHud}
        connection={sync.connection === "offline" ? "error" : sync.connection === "reconnecting" || loadError ? "reconnecting" : "connected"}
        syncLabel={sync.slow ? t("Cập nhật chậm (không có kết nối trực tiếp)") : undefined}
        playerName={st.myName}
      />

      {loadError && <div className="warn notice" role="status">{t("Mất kết nối với phòng. Đang thử kết nối lại…")}</div>}
      {st.legacyGuided && <div className="error notice" role="alert">{t("Ván này dùng chế độ cũ, hãy tạo ván mới.")}</div>}
      {dealt && err && <div className="error notice" role="alert">{t(err)}</div>}
      {recap && <FinishedGame key={recap.gameNo} snapshot={recap} archived={archived}
        onReturn={() => setSt((current) => current && { ...current, pin: undefined })} />}
      {!archived && <>
      {!ended && st.ghostClue && <div className="notice card">{t("Manh mối của Hồn ma")} · <strong>{st.ghostClue}</strong></div>}
      {!ended && st.banished && <div className="notice warn">{t("Bạn tạm rời làng trong ngày này.")}</div>}
      {!ended && st.silenced && <div className="notice warn">{t("Hôm nay bạn không được nói nhưng vẫn có quyền bỏ phiếu.")}</div>}
      {ended && !recap && (
        <section className="card stack">
          <h1>{t("Ván chơi kết thúc")}</h1>
          {st.mySeat !== null && <button type="button" className="btn" onClick={() => void load()}>{t("Thử tải lại")}</button>}
        </section>
      )}
      {!ended && dealt && st.myRole && st.mySeat != null && (
        (
          <div className="stack" style={st.publicState?.deadSeats.includes(st.mySeat) ? { filter: "saturate(0.5)", opacity: 0.88 } : undefined}>
            {st.publicState && (
              <MortalStatusBanner pub={st.publicState} mySeat={st.mySeat} seats={st.seats} />
            )}
            <RoleCard key={`${code}-${st.gameNo}-${st.myRole}-${st.myFaction}`} role={st.myRole} seat={st.mySeat} gameNo={st.gameNo} faction={st.myFaction} />
          </div>
        )
      )}

      {!ended && st.partner && (
        <RoleCard
          key={`${code}-${st.gameNo}-partner-${st.partner.seat}-${st.partner.role}`}
          role={st.partner.role}
          seat={st.partner.seat}
          gameNo={st.gameNo}
          faction="cupid"
          partnerName={st.seats[String(st.partner.seat)] ?? ""}
        />
      )}
      {!ended && dealt && st.myHand && st.mySeat !== null && (
        <div className="stack">
          {st.publicState && <MortalStatusBanner pub={st.publicState} mySeat={st.mySeat} seats={st.seats} />}
          <DoubleFaceCards key={st.gameNo} hand={st.myHand} seat={st.mySeat} gameNo={st.gameNo} ruleset={st.ruleset!}
            faction={st.myFaction ?? doubleFaceFaction(st.myHand)} />
          {st.publicRoles && <details className="card">
            <summary>{t("Vai công khai trên bàn")}</summary>
            <ul className="deck-preset-breakdown">{Object.entries(st.publicRoles).map(([seat, role]) =>
              <li key={seat}>{st.seats[seat] ?? `#${seat}`} · {t(ROLES[role].name)}</li>
            )}</ul>
          </details>}
          {st.partnerAbilities?.roles.map((role) => <RoleCard key={role} role={role} seat={st.partnerAbilities!.seat}
            gameNo={st.gameNo} faction="cupid" partnerName={st.seats[st.partnerAbilities!.seat] ?? ""} />)}
          {st.partnerAbilities?.roles.length === 0 && <p className="card small">{t("Người ghép cặp không có lá chức năng.")}</p>}
        </div>
      )}

      {!ended && dealt && !st.myRole && !st.myHand && (
        <div className="card center">
          <h1>{t("Ván đang diễn ra")}</h1>
          <p className="muted">{t("Bạn chưa có ghế trong ván này. Chờ quản trò mở ván mới nhé.")}</p>
        </div>
      )}

      {!dealt && st.mySeat !== null && !moving && (
        <section className="player-waiting stack">
          <LobbySettings settings={st.lobbySettings?.config ?? null} name={st.myName ?? name} seat={st.mySeat} />
          <div className="card stack">
            <h2>{t("Bàn chơi")}</h2>
            <p className="muted small">{Object.keys(st.seats).length}/{st.seatCount} {t("ghế đã có người")}</p>
            <SeatTable count={st.seatCount}
              view={(seat) => ({ label: st.seats[seat], taken: Boolean(st.seats[seat]), mine: st.mySeat === seat })} />
            {err && <p className="error" role="alert">{t(err)}</p>}
            <div className="deck-buttons">
              <button className="btn" disabled={busy || offline} onClick={() => setMoving(true)}>{t("Đổi ghế")}</button>
              <button className="btn ghost" disabled={busy || offline} onClick={leave}>{t("Rời ghế")}</button>
            </div>
          </div>
        </section>
      )}
      {!dealt && (st.mySeat === null || moving) && (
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
            disabled={(seat) => busy || offline || (Boolean(st.seats[String(seat)]) && st.mySeat !== seat)}
            center={<><b>{Object.keys(st.seats).length}/{st.seatCount}</b><span>{t("người đã ngồi")}</span></>}
          />
          {st.mySeat != null && <button className="btn ghost block" onClick={() => setMoving(false)} disabled={busy}>{t("Quay lại sảnh chờ")}</button>}
        </div>
      )}
      </>}
    </GameShell>
  );
}

function LobbySettings({ settings, name, seat }: { settings: PublicLobbySettings["config"]; name: string; seat: number }) {
  const t = useTranslate();
  const collection = settings && DECK_COLLECTIONS[settings.deckId];
  return <section className="lobby-settings stack" aria-live="polite">
    <div className="waiting-hero">
      <img alt="" src={collection?.artwork ?? "/forest-moon.webp"} width={1200} height={675} />
      <div className="stack">
        <p className="small">{t("Ghế")} {seat} · {name}</p>
        <h1>{t("Sảnh chờ chia bài")}</h1>
        <p>{t(settings ? "Đang chờ Quản trò chia bài." : "Quản trò đang thiết lập bộ bài.")}</p>
      </div>
    </div>
    <div className="lobby-settings-title">
      {collection && <img src={collection.artwork} alt="" width={48} height={48} />}
      <h2>{t(collection?.name ?? "Bộ bài")}</h2>
    </div>
    {collection && settings && <>
      <p className="small">{t(collection.cardsPerPlayer === 2 ? "2 lá/người" : "1 lá/người")} · {t(
        settings.ruleset === "double-public-role" ? "Vai công khai, phe bí mật" : settings.ruleset === "double-secret-roles" ? "Hai lá bí mật" : "Quản trò điều hành trực tiếp",
      )}</p>
      <ul className="deck-preset-breakdown">
        {collection.roles.filter((id) => settings.plannedRoleCounts[id]).map((id) =>
          <li key={id}>{t(ROLES[id].name)} ×{settings.plannedRoleCounts[id]}</li>)}
      </ul>
    </>}
  </section>;
}

function DoubleFaceCards({ hand, seat, gameNo, ruleset, faction }: {
  hand: DoubleFaceHand; seat: number; gameNo: number; ruleset: DoubleFaceRuleset; faction: GameFaction;
}) {
  const t = useTranslate();
  const [card, setCard] = useState(0);
  const labels = ruleset === "double-public-role" ? ["Lá chức năng", "Lá phe"] : ["Lá thứ nhất", "Lá thứ hai"];
  return <section className="stack mortal-hand">
    <div className="chips" role="group" aria-label={t("Hai lá của bạn")}>
      {labels.map((label, index) => <button key={label} type="button" className="chip" aria-pressed={card === index} onClick={() => setCard(index)}>{t(label)}</button>)}
    </div>
    <RoleCard key={card} role={hand[card]} seat={seat} gameNo={gameNo} faction={faction} />
  </section>;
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
      return winnerText(t(ann.winner));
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

function RoleCard({ role, seat, gameNo, faction, partnerName }: {
  role: RoleId;
  seat: number;
  gameNo: number;
  faction?: GameFaction;
  partnerName?: string;
}) {
  const t = useTranslate();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  const r = ROLES[role];
  const team = faction ?? r.team;
  const isPartner = partnerName !== undefined;
  const holdLabel = t(isPartner ? "Bấm giữ để xem vai của người ghép cặp" : "Bấm giữ để xem vai");
  const roleLabel = t(isPartner ? "Vai của người ghép cặp: {0}. {1}. {2}" : "Vai của bạn: {0}. {1}. {2}");
  const art = roleArt(role);
  useEffect(() => {
    const portrait = new window.Image();
    portrait.src = art;
  }, [art]);
  useEffect(() => {
    const hide = () => setOpen(false);
    window.addEventListener("blur", hide);
    window.addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("blur", hide);
      window.removeEventListener("pagehide", hide);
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
      {isPartner ? <h2>{t("Thẻ vai của người ghép cặp")}</h2> : <h1>{t("Thẻ vai của bạn")}</h1>}
      {!isPartner && <p className="muted small">{t("Ghế") + " "}{seat}{" " + t("· Ván") + " "}{gameNo}</p>}
      <button type="button" className="rolecard" data-face={open ? "front" : "back"} data-team={open ? team : undefined}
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
        aria-label={open ? roleLabel.replace("{0}", () => t(r.name)).replace("{1}", () => t(FACTION_LABEL[team])).replace("{2}", () => t(r.short)) : holdLabel}
      >
        {open ? (
          <span className="role-face">
            <img className="role-art" src={art} width={510} height={340} alt="" draggable={false} />
            <span className="role-caption">
              <span className={`role-team team ${team}`}>{t(FACTION_LABEL[team])}</span>
              {isPartner && <span className="role-rule">{t("Ghế")} {seat}{partnerName ? ` · ${partnerName}` : ""}</span>}
              <span className="role-title">{t(r.name)}</span>
              <span className="role-rule">{t(r.short)}</span>
            </span>
          </span>
        ) : (
          <span className="role-face">
            <img className="role-art" src="/roles/back.webp" width={510} height={340} alt="" draggable={false} />
            <span className="role-caption">
              <strong className="role-title">{holdLabel}</strong>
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
