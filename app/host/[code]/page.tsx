"use client";
import { useTranslate } from "@/components/Language";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import QRCode from "qrcode";
import * as Tabs from "@radix-ui/react-tabs";
import { BookOpen, ClipboardList, Copy, Moon, Sun, UsersRound } from "lucide-react";
import { SeatTable } from "@/components/SeatTable";
import { SiteNav } from "@/components/SiteNav";
import { RoleGlyph } from "@/components/RoleGlyph";
import { GuidedHost } from "@/components/GuidedRoom";
import { GameHud, GameShell } from "@/components/GameHud";
import { ManualHost } from "@/components/ManualHost";
import { GUIDED_ROLES, type Guided } from "@/lib/guided";
import { toHostHudState } from "@/lib/hud";
import type {
  ManualNightDraft,
  ManualNightPreview,
  ManualOverrideInput,
  ManualRecordInput,
  PublicGameState,
} from "@/lib/manual";
import { api, ApiError, hostKey, readHostStorage, safeGet, safeSet, usePoll, writeHostStorage } from "@/lib/client";
import {
  GENERAL_RULES,
  MAX_PLAYERS,
  NIGHT_STEPS,
  PRESETS,
  ROLE_ORDER,
  ROLES,
  TEAM_LABEL,
  TEAM_SHORT,
  changeDeckRole,
  resizeDeck,
  total,
  validate,
  type Composition,
  type NightStep,
  type RoleId,
  type Team,
} from "@/lib/roles";
import {
  addLog,
  aliveNeighbors,
  canSecondWolfBite,
  checkWinner,
  foxSmells,
  hang,
  hasRolePower,
  nightHolders,
  validTonight,
  isAlive,
  isWolfSeat,
  kill,
  normalize,
  phaseLabel,
  resolveNight,
  seerSeesWolf,
  startNight,
  wolfChiefSeat,
  type GameState,
  type Roles,
} from "@/lib/game";

interface RoomMeta {
  code: string;
  seatCount: number;
  status: "lobby" | "dealt";
  roles: Roles | null;
  gameNo: number;
  createdAt: number;
}
type Seats = Record<string, string>;
type Game = GameState;
type Progress = { gameNo: number; revision: number; game: Game; dirty: boolean };
type Update = (fn: (g: Game) => Game) => void;
type Nm = (s: number | null | undefined) => string;

export default function HostPage() {
  const t = useTranslate();
  const code = String(useParams<{ code: string }>().code).toUpperCase();
  const [token, setToken] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomMeta | null>(null);
  const [seats, setSeats] = useState<Seats>({});
  const [game, setGame] = useState<Game | null>(null);
  const [guided, setGuided] = useState<{ state: Guided; serverNow: number } | null>(null);
  const [manualV2, setManualV2] = useState(false);
  const [manualDraft, setManualDraft] = useState<ManualNightDraft | null>(null);
  const [publicState, setPublicState] = useState<PublicGameState | null>(null);
  const [manualBusy, setManualBusy] = useState(false);
  const [gameRevision, setGameRevision] = useState(0);
  const [realtimeUrl, setRealtimeUrl] = useState<string>();
  const [err, setErr] = useState("");
  const [fatal, setFatal] = useState("");
  const progress = useRef<Progress | null>(null);
  const saving = useRef(false);
  const request = useRef(0);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "error" | "conflict">("saved");

  const save = useCallback(async () => {
    if (!token || saving.current || !progress.current?.dirty) return;
    saving.current = true;
    setSaveStatus("saving");
    try {
      while (progress.current?.dirty) {
        const snapshot: Progress = progress.current;
        const sent = snapshot.game;
        const r = await api<{ gameRevision: number }>("POST", token, {
          action: "saveGame", code, gameNo: snapshot.gameNo, gameRevision: snapshot.revision, game: sent,
        });
        if (progress.current !== snapshot) break;
        snapshot.revision = r.gameRevision;
        snapshot.dirty = snapshot.game !== sent;
        safeSet(`masoi:game:${code}:${snapshot.gameNo}`, JSON.stringify(snapshot));
      }
      setSaveStatus("saved");
    } catch (e) {
      setSaveStatus(e instanceof ApiError && e.status === 409 ? "conflict" : "error");
      setErr("Chưa lưu lên máy chủ: " + (e as Error).message);
    } finally {
      saving.current = false;
    }
  }, [token, code]);

  useEffect(() => {
    const t = readHostStorage(hostKey(code));
    setToken(t ?? "");
    if (t) writeHostStorage("masoi:lastHost", code);
  }, [code]);

  const load = useCallback(
    async (reloadGame = false) => {
      if (!token) return;
      const id = ++request.current;
      try {
        const r = await api<{
          as: string;
          room: RoomMeta;
          seats: Seats;
          game: Game | null;
          gameRevision: number;
          guided?: Guided;
          manualV2?: boolean;
          manualDraft?: ManualNightDraft | null;
          publicState?: PublicGameState | null;
          serverNow: number;
          realtimeUrl?: string;
        }>(
          "GET",
          token,
          undefined,
          `?code=${code}&game=1`,
        );
        if (id !== request.current) return;
        if (r.as !== "host") return setFatal("Máy này không phải máy quản trò của phòng " + code + ".");
        setRoom(r.room);
        setSeats(r.seats);
        setRealtimeUrl(r.realtimeUrl);
        setGuided(r.guided ? { state: r.guided, serverNow: r.serverNow } : null);
        setManualV2(Boolean(r.manualV2));
        setGameRevision(r.gameRevision);
        setPublicState(r.publicState ?? null);
        if (r.manualV2 && r.game) {
          progress.current = null;
          setGame(normalize(r.game));
          setManualDraft(r.manualDraft ?? null);
          setSaveStatus("saved");
        } else if (r.guided && r.game) {
          progress.current = null;
          setManualDraft(null);
          setGame(r.game);
        } else if (r.room.status === "lobby") {
          progress.current = null;
          setManualDraft(null);
          setGame(null);
          setSaveStatus("saved");
        } else if (r.game && (reloadGame || progress.current?.gameNo !== r.room.gameNo)) {
          const loaded = { gameNo: r.room.gameNo, revision: r.gameRevision, game: normalize(r.game), dirty: false };
          const backup = safeGet(`masoi:game:${code}:${r.room.gameNo}`);
          if (backup && !reloadGame) {
            try {
              const local = JSON.parse(backup) as typeof loaded;
              if (local.dirty && local.game && local.revision === loaded.revision) {
                loaded.game = normalize(local.game);
                loaded.dirty = true;
              }
            } catch {}
          }
          progress.current = loaded;
          setGame(loaded.game);
          setSaveStatus("saved");
          if (loaded.dirty) void save();
        }
        setFatal("");
      } catch (e) {
        if (id !== request.current) return;
        const m = (e as Error).message;
        if (m.includes("Không tìm thấy")) setFatal(m);
        else setErr(m);
      }
    },
    [token, code, save],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const pollMs = !token || fatal ? null : guided && guided.state.stage !== "finished" ? 1500 : room?.status === "lobby" ? 2000 : null;
  usePoll(load, pollMs, guided ? {
    stage: guided.state.stage, deadline: guided.state.deadline, serverNow: guided.serverNow,
  } : undefined, token && !fatal ? realtimeUrl : undefined, guided?.state.stage === "task" || guided?.state.stage === "vote");

  const update: Update = useCallback((fn) => {
    const current = progress.current;
    if (!current) return;
    const next = fn(current.game);
    if (next === current.game) return;
    current.game = next;
    current.dirty = true;
    safeSet(`masoi:game:${code}:${current.gameNo}`, JSON.stringify(current));
    setGame(next);
    void save();
  }, [code, save]);

  async function act(body: Record<string, unknown>) {
    setErr("");
    try {
      await api("POST", token ?? "", { code, gameNo: room?.gameNo, ...body });
      await load();
      return true;
    } catch (e) {
      setErr((e as Error).message);
      await load();
      return false;
    }
  }

  async function reset() {
    if (confirm(t("Kết thúc ván này và quay về sảnh? Người chơi giữ nguyên ghế."))) await act({ action: "reset" });
  }

  async function manualPost<T>(body: Record<string, unknown>): Promise<T | null> {
    if (!token || !room) return null;
    setManualBusy(true);
    setErr("");
    try {
      const res = await api<T>("POST", token, {
        code,
        gameNo: room.gameNo,
        gameRevision,
        ...body,
      });
      return res;
    } catch (e) {
      setErr((e as Error).message);
      await load(true);
      return null;
    } finally {
      setManualBusy(false);
    }
  }

  async function handleManualRecord(input: ManualRecordInput) {
    if (!manualDraft) return;
    const res = await manualPost<{ draft: ManualNightDraft }>({
      action: "manualRecordAction",
      draftRevision: manualDraft.revision,
      input,
    });
    if (res?.draft) setManualDraft(res.draft);
  }

  async function handleManualPreview(): Promise<ManualNightPreview | null> {
    if (!manualDraft) return null;
    const res = await manualPost<{ preview: ManualNightPreview; draft: ManualNightDraft }>({
      action: "manualPreviewNight",
      draftRevision: manualDraft.revision,
    });
    if (res?.draft) setManualDraft(res.draft);
    return res?.preview ?? null;
  }

  async function handleManualPublishNight() {
    if (!manualDraft) return;
    const opId = crypto.randomUUID?.() ?? String(Date.now());
    const res = await manualPost<{ game: Game; gameRevision: number; publicState: PublicGameState }>({
      action: "manualPublishNight",
      draftRevision: manualDraft.revision,
      opId,
    });
    if (res?.game) {
      setGame(normalize(res.game));
      setGameRevision(res.gameRevision);
      setPublicState(res.publicState);
      setManualDraft(null);
    }
  }

  async function handleManualPublishDay(seat: number | null) {
    const opId = crypto.randomUUID?.() ?? String(Date.now());
    const res = await manualPost<{ game: Game; gameRevision: number; publicState: PublicGameState }>({
      action: "manualPublishDay",
      seat,
      opId,
    });
    if (res?.game) {
      setGame(normalize(res.game));
      setGameRevision(res.gameRevision);
      setPublicState(res.publicState);
    }
  }

  async function handleManualResolveHunter(seat: number | null) {
    const opId = crypto.randomUUID?.() ?? String(Date.now());
    const res = await manualPost<{ game: Game; gameRevision: number; publicState: PublicGameState }>({
      action: "manualResolveHunter",
      seat,
      opId,
    });
    if (res?.game) {
      setGame(normalize(res.game));
      setGameRevision(res.gameRevision);
      setPublicState(res.publicState);
    }
  }

  async function handleManualStartNight() {
    const opId = crypto.randomUUID?.() ?? String(Date.now());
    const res = await manualPost<{ game: Game; gameRevision: number; draft: ManualNightDraft; publicState: PublicGameState }>({
      action: "manualStartNight",
      opId,
    });
    if (res?.game) {
      setGame(normalize(res.game));
      setGameRevision(res.gameRevision);
      setManualDraft(res.draft);
      setPublicState(res.publicState);
    }
  }

  async function handleManualOverride(override: ManualOverrideInput): Promise<boolean> {
    const opId = crypto.randomUUID?.() ?? String(Date.now());
    const res = await manualPost<{ game: Game; gameRevision: number; publicState: PublicGameState | null }>({
      action: "manualOverride",
      override,
      opId,
    });
    if (res?.game) {
      setGame(normalize(res.game));
      setGameRevision(res.gameRevision);
      if (res.publicState) setPublicState(res.publicState);
      return true;
    }
    return false;
  }

  if (token === null) return <SiteNav roomContext={t("Sổ tay quản trò")} />;
  if (!token || fatal)
    return (
      <>
        <SiteNav roomContext={t(`Phòng ${code}`)} />
        <div className="error">{t(fatal || `Máy này không giữ quyền quản trò của phòng ${code}. Hãy mở bằng máy đã tạo phòng hoặc tạo phòng mới.`)}</div>
        <p />
        <a className="btn block" href="/">{t("Về trang chủ")}</a>
      </>
    );
  if (!room) return (
    <><SiteNav roomContext={t(`Quản trò · Phòng ${code}`)} /><div className="card stack" role="status">
      {err ? <><div className="error">{t(err)}</div><button className="btn" onClick={() => void load()}>{t("Thử tải lại")}</button></> : t("Đang tải phòng…")}
    </div></>
  );

  const hostHud = toHostHudState({
    status: room.status,
    gameNo: room.gameNo,
    seatCount: room.seatCount,
    seatedCount: Object.keys(seats).length,
    publicState,
    game,
    guidedStage: guided?.state.stage,
  });

  const connState =
    saveStatus === "error" || saveStatus === "conflict"
      ? "error"
      : manualBusy || saveStatus === "saving"
      ? "reconnecting"
      : "connected";

  const syncText =
    manualBusy
      ? t("Đang đồng bộ…")
      : saveStatus === "saving"
      ? t("Đang lưu ván…")
      : saveStatus === "conflict"
      ? t("Xung đột phiên bản")
      : saveStatus === "error"
      ? t("Chưa lưu lên máy chủ")
      : undefined;

  return (
    <GameShell hud={hostHud}>
      <GameHud
        code={code}
        role="host"
        hud={hostHud}
        connection={connState}
        syncLabel={syncText}
      />
      {err && (
        <div className="error notice" role="alert">
          {t(err)}
        </div>
      )}
      {room.status === "dealt" && !guided && !manualV2 && (
        <div className="sync-status" role="status">
          {saveStatus === "saving" ? t("Đang lưu ván…") : saveStatus === "saved" ? t("Đã lưu ván") : t("Thay đổi đang lưu trên máy này")}
          {saveStatus === "error" && <button type="button" className="btn ghost sm" onClick={() => void save()}>{t("Thử lưu lại")}</button>}
          {saveStatus === "conflict" && <button type="button" className="btn ghost sm" onClick={() => {
            if (!confirm(t("Tải bản trên máy chủ và bỏ thay đổi chưa lưu trong màn hình này?"))) return;
            setErr("");
            void load(true);
          }}>{t("Tải bản trên máy chủ")}</button>}
        </div>
      )}
      {room.status === "lobby" ? (
        <Lobby room={room} seats={seats} act={act} />
      ) : guided && game && room.roles ? (
        <GuidedHost key={room.gameNo} state={guided.state} serverNow={guided.serverNow} game={game} seats={seats} roles={room.roles}
          next={(turn) => act({ action: "guidedNext", turn })} reset={() => void reset()} />
      ) : manualV2 && game && room.roles ? (
        <ManualHost
          key={room.gameNo}
          code={room.code}
          gameNo={room.gameNo}
          gameRevision={gameRevision}
          roles={room.roles}
          seats={seats}
          game={game}
          draft={manualDraft}
          publicState={publicState}
          busy={manualBusy}
          onRecord={handleManualRecord}
          onPreview={handleManualPreview}
          onPublishNight={handleManualPublishNight}
          onPublishDay={handleManualPublishDay}
          onResolveHunter={handleManualResolveHunter}
          onStartNight={handleManualStartNight}
          onOverride={handleManualOverride}
          onReset={() => void reset()}
        />
      ) : game && room.roles ? (
        <GameView
          key={room.gameNo}
          roles={room.roles}
          seats={seats}
          seatCount={room.seatCount}
          game={game}
          update={update}
          onReset={() => void reset()}
        />
      ) : (
        <p className="muted">{t("Đang tải ván…")}</p>
      )}
    </GameShell>
  );
}

/* ------------------------------------------------------------------ */
type DeckDraft = { composition: Composition; size: number };
const DECK_TEAMS: Team[] = ["village", "wolf", "solo"];

function Lobby({
  room,
  seats,
  act,
}: {
  room: RoomMeta;
  seats: Seats;
  act: (b: Record<string, unknown>) => Promise<boolean>;
}) {
  const t = useTranslate();
  const [qr, setQr] = useState("");
  const [url, setUrl] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const seated = Object.keys(seats).length;
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];
  const [draft, setDraft] = useState<DeckDraft | null>(null);
  const [team, setTeam] = useState<Team>("wolf");
  const draftKey = `masoi:deck:${room.code}:${room.createdAt}`;
  const deckSize = seated || room.seatCount;
  const comp = draft ? resizeDeck(draft.composition, draft.size, deckSize) : preset.make(deckSize);
  const { errors, warnings } = validate(comp, deckSize);
  const inDeck = ROLE_ORDER.filter((id) => (comp[id] ?? 0) > 0);
  const roleCount = total(comp);
  const [dealing, setDealing] = useState(false);
  const [guidedMode, setGuidedMode] = useState(false);
  const [discussionMinutes, setDiscussionMinutes] = useState<3 | 5>(3);
  const supportsGuided = ROLE_ORDER.every((id) => !comp[id] || GUIDED_ROLES.includes(id));
  const useGuided = guidedMode && supportsGuided;

  useEffect(() => {
    const saved = safeGet("masoi:preset");
    if (saved && PRESETS.some((p) => p.id === saved)) setPresetId(saved);
    if (safeGet("masoi:discussionMinutes") === "5") setDiscussionMinutes(5);
    const u = `${location.origin}/p/${room.code}`;
    setUrl(u);
    QRCode.toDataURL(u, { margin: 4, width: 360 }).then(setQr).catch(() => {});
  }, [room.code]);

  useEffect(() => {
    try {
      const saved = safeGet(draftKey);
      setDraft(saved ? JSON.parse(saved) as DeckDraft | null : null);
    } catch {
      setDraft(null);
    }
  }, [draftKey]);

  const saveDraft = (next: DeckDraft | null) => {
    setDraft(next);
    safeSet(draftKey, JSON.stringify(next));
  };

  return (
    <div className="lobby-layout">
      <section className="card invite-card paper">
        <div className="stack">
          <h1>{t("Sảnh chờ")}</h1>
          <p className="muted small">{t("Quét QR hoặc nhập mã để chọn ghế.")}</p>
          <div className="roomcode" aria-label={t(`Mã phòng ${room.code}`)}>{room.code}</div>
          {url && <input className="invite-link" aria-label={t("Link vào phòng")} type="text" readOnly value={url}
            onFocus={(event) => event.currentTarget.select()} />}
          <button className="btn" disabled={!url} onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopyStatus("Đã sao chép link.");
            } catch {
              setCopyStatus("Chọn ô link để sao chép thủ công.");
            }
          }}><Copy size={17} aria-hidden="true" />{" " + t("Sao chép link")}</button>
          {copyStatus && <p className="small muted" role="status">{t(copyStatus)}</p>}
        </div>
        <div className="qr-slot">{qr && <img className="qr" src={qr} alt={t(`QR vào phòng ${room.code}`)} width={160} height={160} />}</div>
      </section>

      <section className="card lobby-board">
        <div className="row between">
          <h2>{t("Bàn chơi")}</h2>
          <div className="stepper" role="group" aria-label={t("Số ghế quanh bàn")}>
            <button type="button" aria-label={t("Giảm số ghế")} disabled={room.seatCount <= 3} onClick={() => act({ action: "config", seatCount: room.seatCount - 1 })}>−</button>
            <span>{room.seatCount}</span>
            <button type="button" aria-label={t("Tăng số ghế")} disabled={room.seatCount >= MAX_PLAYERS} onClick={() => act({ action: "config", seatCount: room.seatCount + 1 })}>+</button>
          </div>
        </div>
        <SeatTable
          count={room.seatCount}
          view={(s) => ({ label: seats[String(s)], taken: !!seats[String(s)] })}
          onSeat={(s) => {
            const nm = seats[String(s)];
            if (nm && confirm(t(`Mời "${nm}" ra khỏi ghế ${s}?`))) act({ action: "kick", seat: s });
          }}
          disabled={(s) => !seats[String(s)]}
          center={
            <>
              <div className="phase">{seated}/{room.seatCount}</div>
              <div className="small muted">{t("đã ngồi")}</div>
              <div className="small muted">{t("Chạm tên để mời ra")}</div>
            </>
          }
        />
      </section>

      <section className="card stack lobby-deck">
        <div className="stack deck-intro">
          <h2>{t("Chọn bộ bài")}</h2>
          <div className="chips">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                className={`chip ${p.id === presetId && !draft ? "on" : ""}`}
                aria-pressed={p.id === presetId && !draft}
                onClick={() => {
                  setPresetId(p.id);
                  safeSet("masoi:preset", p.id);
                  saveDraft(null);
                }}
              >
                {t(p.name)}
              </button>
            ))}
            <button
              type="button"
              className={`chip ${draft ? "on" : ""}`}
              aria-pressed={!!draft}
              onClick={() => {
                if (draft) return;
                setTeam("wolf");
                saveDraft({ composition: comp, size: deckSize });
              }}
            >
              {t("Tự chỉnh vai")}
            </button>
          </div>
          <p className="small muted deck-description">
            {draft ? t("Dùng + và − để chỉnh số lá. Khi bộ đã đủ, thêm vai đặc biệt sẽ thay một Dân làng nếu còn.") : t(preset.desc)}
          </p>
        </div>
        <section className="stack deck-section">
          <div className="row between">
            <h3>{seated ? t(`Bộ vai cho ${seated} người`) : t(`Bộ vai dự kiến cho ${deckSize} ghế`)}</h3>
            <b className="small deck-count" role="status" aria-label={t("Tổng vai")}>{roleCount} / {deckSize}</b>
          </div>
          {draft ? (
            <Tabs.Root className="stack deck-editor" value={team} onValueChange={(value) => setTeam(value as Team)}>
              <Tabs.List className="chips" aria-label={t("Chọn phe để chỉnh vai")}>
                {DECK_TEAMS.map((group) => {
                  const count = inDeck.filter((id) => ROLES[id].team === group).reduce((sum, id) => sum + (comp[id] ?? 0), 0);
                  return (
                    <Tabs.Trigger key={group} value={group} className={`chip ${team === group ? "on" : ""}`}>
                      {t(TEAM_LABEL[group])} <span className="deck-team-count">{count}</span>
                    </Tabs.Trigger>
                  );
                })}
              </Tabs.List>
              {DECK_TEAMS.map((group) => (
                <Tabs.Content key={group} value={group}>
                  <ul className="deck-roles">
                    {ROLE_ORDER.filter((id) => ROLES[id].team === group).map((id) => (
                      <RoleCountRow
                        key={id}
                        id={id}
                        n={comp[id] ?? 0}
                        onChange={(delta) => saveDraft({ composition: changeDeckRole(comp, deckSize, id, delta), size: deckSize })}
                      />
                    ))}
                  </ul>
                </Tabs.Content>
              ))}
            </Tabs.Root>
          ) : (
            <ul className="deck-roles">
              {inDeck.map((id) => <RoleCountRow key={id} id={id} n={comp[id] ?? 0} />)}
            </ul>
          )}
          {seated === 0 && <div className="error">{t("Cần ít nhất 3 người đã ngồi ghế.")}</div>}
          {errors.map((e) => <div key={e} className="error">{t(e)}</div>)}
          {seated > 0 && warnings.map((w) => <div key={w} className="warn">{t(w)}</div>)}
        </section>
        <section className="stack deck-section">
          <h3>{t("Cách chơi")}</h3>
          <div className="chips" role="radiogroup" aria-label={t("Chọn chế độ chơi")}>
            <button
              type="button"
              role="radio"
              aria-checked={!useGuided}
              className={`chip ${!useGuided ? "on" : ""}`}
              onClick={() => setGuidedMode(false)}
            >
              {t("Quản trò điều hành trực tiếp")}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={useGuided}
              disabled={!supportsGuided}
              className={`chip ${useGuided ? "on" : ""}`}
              onClick={() => setGuidedMode(true)}
            >
              {t("Thao tác trên điện thoại")}
            </button>
          </div>
          <p className="small muted">
            {useGuided
              ? t("Điện thoại tự gọi từng lượt và nhận phiếu bầu.")
              : t("Người chơi nhận vai trên điện thoại; quản trò gọi lượt, ghi nhận và công bố kết quả.")}
          </p>
          {!supportsGuided && <p className="small muted">{t("Bộ vai này có vai cần quản trò nhập kết quả.")}</p>}
          {useGuided && <label className="guided-field">{t("Thời gian thảo luận") + " "}<select value={discussionMinutes} onChange={(event) => {
              const minutes = event.target.value === "5" ? 5 : 3;
              setDiscussionMinutes(minutes);
              safeSet("masoi:discussionMinutes", String(minutes));
            }}>
              <option value={3}>{t("3 phút")}</option>
              <option value={5}>{t("5 phút")}</option>
            </select>
          </label>}
          <button
            className="btn primary block"
            disabled={seated < 3 || errors.length > 0 || dealing}
            onClick={async () => {
              if (!confirm(t(`Chia vai cho ${seated} người? Sau khi chia sẽ khoá phòng.`))) return;
              setDealing(true);
              await act({ action: "deal", composition: comp, mode: useGuided ? "guided" : "manual", discussionMinutes });
              setDealing(false);
            }}
          >
            {dealing ? t("Đang chia…") : t("Chia vai ngẫu nhiên")}
          </button>
        </section>
      </section>
    </div>
  );
}

function RoleCountRow({ id, n, onChange }: { id: RoleId; n: number; onChange?: (delta: -1 | 1) => void }) {
  const t = useTranslate();
  const role = ROLES[id];
  const name = t(role.name);
  return (
    <li>
      <div className="deck-role-copy" data-team={role.team}>
        <RoleGlyph id={id} />
        <div className="deck-role-label"><b>{name}</b>
          {!onChange && <span className={`tag ${role.team}`}>{t(TEAM_SHORT[role.team])}</span>}
        </div>
        {onChange && <p className="small muted">{t(role.short)}</p>}
      </div>
      {onChange ? (
        <div className="stepper" role="group" aria-label={name}>
          <button type="button" onClick={() => onChange(-1)} aria-label={t(`Giảm vai ${name}`)} disabled={n <= 0}>−</button>
          <span>{n}</span>
          <button type="button" onClick={() => onChange(1)} aria-label={t(`Thêm vai ${name}`)} disabled={n >= role.max}>+</button>
        </div>
      ) : <b className="deck-count">×{n}</b>}
    </li>
  );
}

/* ------------------------------------------------------------------ */
type Tab = "play" | "seats" | "log" | "rules";

interface Ctx {
  roles: Roles;
  seatNums: number[];
  game: Game;
  update: Update;
  nm: Nm;
  withWinner: (g: Game) => Game;
  logDeaths: (g: Game, died: number[]) => Game;
}

function GameView({
  roles,
  seats,
  seatCount,
  game,
  update,
  onReset,
}: {
  roles: Roles;
  seats: Seats;
  seatCount: number;
  game: Game;
  update: Update;
  onReset: () => void;
}) {
  const t = useTranslate();
  const [tab, setTab] = useState<Tab>("play");
  const seatNums = useMemo(() => Object.keys(roles).map(Number).sort((a, b) => a - b), [roles]);
  const nm: Nm = (s) => (s == null ? "—" : `${s}·${seats[String(s)] ?? "?"}`);
  const roleOf = (s: number) => ROLES[roles[String(s)]];

  const withWinner = (g: Game): Game => {
    if (g.winner || g.pendingHunter) return g;
    const w = checkWinner(g, roles);
    if (w && w !== g.winner) return addLog({ ...g, winner: w }, w, "win");
    return g;
  };
  const logDeaths = (g: Game, died: number[]): Game => {
    let next = g;
    for (const s of died) next = addLog(next, `☠️ ${nm(s)} (${roleOf(s).name}) — ${next.dead[String(s)]}`, "death");
    if (died.some((s) => hasRolePower(next, roles, s, "hunter"))) next = addLog(next, "🏹 Thợ săn chết — mời Thợ săn bắn 1 người.");
    if (died.some((s) => roles[String(s)] === "wolfcub")) next = addLog(next, "🐾 Sói con chết. Đêm tới bầy được cắn thêm một người nếu không có Sói Trùm còn sống.");
    if (died.some((s) => hasRolePower(next, roles, s, "seer")) && seatNums.some((s) => hasRolePower(next, roles, s, "apprentice") && isAlive(next, s)))
      next = addLog(next, "📘 Tiên tri chết — Tiên tri tập sự lên thay (chạm báo cho họ).");
    return next;
  };
  const doKill = (g: Game, seat: number, cause: string): Game => {
    const r = kill(g, roles, seat, cause);
    return withWinner(logDeaths(r.g, r.died));
  };
  const ctx: Ctx = { roles, seatNums, game, update, nm, withWinner, logDeaths };

  const aliveCount = seatNums.filter((s) => isAlive(game, s)).length;
  const wolvesAlive = seatNums.filter((s) => isAlive(game, s) && isWolfSeat(game, roles, s)).length;

  return (
    <>
      <nav className="tabs" aria-label={t("Điều khiển ván")}>
        {([
          ["play", game.phase.kind === "night" ? t("Đêm") : t("Ngày"), game.phase.kind === "night" ? Moon : Sun],
          ["seats", t("Ghế"), UsersRound],
          ["log", t("Nhật ký"), ClipboardList],
          ["rules", t("Luật"), BookOpen],
        ] as const).map(([key, label, Icon]) => (
          <button key={key} type="button" className={tab === key ? "on" : ""} aria-current={tab === key ? "true" : undefined}
            onClick={() => setTab(key)}><Icon size={17} aria-hidden="true" />{label}</button>
        ))}
      </nav>

      {game.winner && <h1 className="banner" role="status">{t(game.winner)}</h1>}
      {tab === "play" && (game.pendingHunter || game.winner) && game.announce && <p className="warn notice">{t(game.announce)}</p>}

      {game.pendingHunter && (
        <HunterCard
          seatNums={seatNums.filter((s) => isAlive(game, s))}
          nm={nm}
          onShoot={(s) => update((g) => {
            if (!g.pendingHunter || !isAlive(g, s)) return g;
            return doKill(addLog({ ...g, pendingHunter: false }, `🏹 Thợ săn bắn ${nm(s)}`), s, "Bị Thợ săn bắn");
          })}
          onSkip={() => update((g) => g.pendingHunter
            ? withWinner(addLog({ ...g, pendingHunter: false }, "🏹 Thợ săn không bắn ai"))
            : g)}
        />
      )}

      {tab === "play" && !game.winner && !game.pendingHunter && (game.phase.kind === "night" ? <NightControl {...ctx} /> : <DayControl key={game.phase.n} {...ctx} />)}

      {tab === "seats" && (
        <>
          <SeatTable
            count={seatCount}
            view={(s) => {
              const id = roles[String(s)];
              return { label: seats[String(s)], icon: id ? ROLES[id].icon : undefined, taken: !!id, dead: !!id && !isAlive(game, s) };
            }}
            center={
              <>
                <div className="phase">{aliveCount}</div>
                <div className="small muted">{t("còn sống")}</div>
                <div className="small">
                  🐺 {wolvesAlive}{" " + t("· khác") + " "}{aliveCount - wolvesAlive}
                </div>
              </>
            }
          />
          <div className="card">
            <ul className="plist">
              {seatNums.map((s) => {
                const r = roleOf(s);
                const alive = isAlive(game, s);
                return (
                  <li key={s} className={alive ? "" : "dead"}>
                    <span className="num">{s}</span>
                    <div className="grow">
                      <div className="who">
                        <b>{seats[String(s)] ?? "?"}</b>{" "}
                        <span className={`tag ${r.team}`}>
                          {r.icon} {t(r.name)}
                        </span>
                      </div>
                      <div className="row seat-tags">
                        {game.lovers?.includes(s) && <span className="tag gold">{t("💘 cặp đôi")}</span>}
                        {game.converted.includes(s) && <span className="tag wolf">{t("đã hoá Sói")}</span>}
                        {game.revealed.includes(s) && <span className="tag gold">{t("đã lật bài")}</span>}
                        {game.charmed.includes(s) && <span className="tag solo">{t("bị bùa")}</span>}
                        {!alive && <span className="small muted">{t(game.dead[String(s)])}</span>}
                      </div>
                    </div>
                    <button
                      className={`btn sm ${alive ? "danger" : ""}`}
                      onClick={() => {
                        if (alive) {
                          if (confirm(t(`Đánh dấu ${nm(s)} đã chết?`))) update((g) => doKill(g, s, "Quản trò đánh dấu"));
                        } else if (confirm(t(`Cho ${nm(s)} sống lại (sửa nhầm)?`))) {
                          update((g) => {
                            const dead = { ...g.dead };
                            delete dead[String(s)];
                            const other = g.lovers?.find((seat) => seat !== s);
                            if (g.lovers?.includes(s) && other != null && dead[String(other)] === "Chết theo người yêu") delete dead[String(other)];
                            return withWinner(addLog({ ...g, dead, winner: null,
                              pendingHunter: g.pendingHunter && !hasRolePower(g, roles, s, "hunter"),
                            }, `↩️ Sửa: ${nm(s)} còn sống`));
                          });
                        }
                      }}
                    >
                      {alive ? t("Chết") : t("Hồi")}
                    </button>
                    <input
                      type="text"
                      aria-label={t(`Ghi chú ghế ${s}`)}
                      placeholder={t("Ghi chú…")}
                      defaultValue={game.notes[String(s)] ?? ""}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v !== (game.notes[String(s)] ?? "")) update((g) => ({ ...g, notes: { ...g.notes, [String(s)]: v } }));
                      }}
                      className="seat-note"
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}

      {tab === "log" && <LogTab game={game} update={update} />}

      {tab === "rules" && <RulesTab present={new Set(Object.values(roles))} />}

      <hr />
      <button className="btn ghost block" onClick={onReset}>{t("Kết thúc ván · Về sảnh chia ván mới") + " "}</button>
    </>
  );
}

function SeatSelect({
  value,
  onChange,
  options,
  nm,
  placeholder = "— chọn người —",
  disabled,
}: {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  options: number[];
  nm: Nm;
  placeholder?: string;
  disabled?: boolean;
}) {
  const t = useTranslate();
  return (
    <select aria-label={t(placeholder).replace(/—/g, "").trim()} value={options.includes(value ?? -1) ? value! : ""} disabled={disabled} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">{t(placeholder)}</option>
      {options.map((s) => (
        <option key={s} value={s}>
          {nm(s)}
        </option>
      ))}
    </select>
  );
}

function HunterCard({ seatNums, nm, onShoot, onSkip }: { seatNums: number[]; nm: Nm; onShoot: (s: number) => void; onSkip: () => void }) {
  const t = useTranslate();
  const [target, setTarget] = useState<number | null>(null);
  return (
    <div className="card stack" style={{ borderColor: "var(--moon-dim)" }}>
      <h3>{t("🏹 Thợ săn vừa chết — mời bắn 1 người")}</h3>
      <SeatSelect value={target} onChange={setTarget} options={seatNums} nm={nm} />
      <div className="row">
        <button className="btn danger grow" disabled={target == null || !seatNums.includes(target)} onClick={() => target != null && seatNums.includes(target) && onShoot(target)}>{t("Bắn") + " "}</button>
        <button className="btn grow" onClick={onSkip}>{t("Không bắn") + " "}</button>
      </div>
    </div>
  );
}

function Verdict({ yes, text }: { yes: boolean; text: string }) {
  const t = useTranslate();
  return <div className={yes ? "error" : "ok"}>{t(text)}</div>;
}

/* ------------------------------------------------------------------ */
function NightControl({ roles, seatNums, game, update, nm, withWinner, logDeaths }: Ctx) {
  const t = useTranslate();
  const alive = seatNums.filter((s) => isAlive(game, s));
  const dead = seatNums.filter((s) => !isAlive(game, s));
  const n = game.phase.n;
  const nightChoice = game.tonight;
  const setT = (patch: Partial<Game["tonight"]>) => update((g) => ({ ...g, tonight: { ...g.tonight, ...patch } }));
  const setPick = (id: string, i: number, v: number | null) =>
    update((g) => {
      const arr: (number | null)[] = i === 0 ? [] : [...(g.tonight.picks[id] ?? [])];
      arr[i] = v;
      return { ...g, tonight: { ...g.tonight, picks: { ...g.tonight.picks, [id]: arr.filter((x): x is number => x != null) } } };
    });
  const holders = (step: NightStep) => nightHolders(game, roles, step);
  const steps = NIGHT_STEPS.filter(
    (s) => holders(s).length > 0 && (!s.firstNightOnly || n === 1) && (!s.evenNightsOnly || n % 2 === 0),
  );
  const present = (id: RoleId) => seatNums.some((s) => roles[String(s)] === id);
  const aliveRole = (id: RoleId) => alive.some((s) => hasRolePower(game, roles, s, id));

  const resolve = () =>
    update((g) => {
      if (g.phase.kind !== "night" || g.pendingHunter || g.winner) return g;
      const tt = validTonight(g, roles);
      const p = tt.picks;
      const summary: string[] = [];
      if (present("guard")) summary.push(`🛡️ Bảo vệ ${nm(tt.guard)}`);
      summary.push(`🐺 Sói cắn ${nm(tt.wolf)}${tt.wolf2 != null ? ` + ${nm(tt.wolf2)}` : ""}${tt.curse ? " (nguyền)" : ""}`);
      if (p.seer?.[0] != null) summary.push(`🔮 Soi ${nm(p.seer[0])} → ${seerSeesWolf(g, roles, p.seer[0]) ? "Sói" : "không phải Sói"}`);
      if (p.wolfseer?.[0] != null) summary.push(`👁️ Sói tiên tri xem ${nm(p.wolfseer[0])}`);
      if (p.sorcerer?.[0] != null) summary.push(`🧙 Pháp sư xem ${nm(p.sorcerer[0])}`);
      if (p.fox?.[0] != null) summary.push(`🦊 Cáo đánh hơi ${nm(p.fox[0])} → ${foxSmells(g, roles, p.fox[0]) ? "có Sói" : "không có"}`);
      if (p.medium?.[0] != null) summary.push(`🕯️ Thầy đồng hỏi ${nm(p.medium[0])}`);
      if (tt.save && tt.wolf != null) summary.push(`💚 Phù thủy cứu ${nm(tt.wolf)}`);
      if (tt.poison != null) summary.push(`☠️ Phù thủy độc ${nm(tt.poison)}`);
      if (p.serialkiller?.[0] != null) summary.push(`🔪 Sát nhân chọn ${nm(p.serialkiller[0])}`);
      if (p.whitewolf?.[0] != null) summary.push(`🤍 Sói trắng chọn ${nm(p.whitewolf[0])}`);
      if (p.piper?.length) summary.push(`🎶 Bỏ bùa ${p.piper.map((s) => nm(s)).join(", ")}`);
      let next = addLog(g, summary.join(" · "));
      const r = resolveNight(next, roles);
      next = { ...r.g, phase: g.phase };
      for (const note of r.notes) next = addLog(next, note);
      next = logDeaths(next, r.died);
      let announce = r.died.length
        ? `Đêm qua ${r.died.map((s) => nm(s)).join(", ")} đã chết.`
        : "Đêm qua là một đêm bình yên, không ai chết.";
      const bear = seatNums.find((s) => hasRolePower(next, roles, s, "beartamer") && isAlive(next, s));
      if (bear != null) {
        const growl = aliveNeighbors(next, roles, bear).some((x) => isWolfSeat(next, roles, x));
        announce += growl ? " 🐻 Con gấu GẦM!" : " 🐻 Con gấu im lặng.";
      }
      return withWinner({ ...next, phase: r.g.phase, announce });
    });

  const guardBad = nightChoice.guard != null && nightChoice.guard === game.guardLast;

  return (
    <div className="card">
      <div className="row between">
        <h1 className="phase"><Moon aria-hidden="true" /> {t(phaseLabel(game.phase))}</h1>
        <span className="tag">{alive.length}{" " + t("người sống")}</span>
      </div>
      <p className="call muted" style={{ fontStyle: "italic" }}>{t("“Trời tối rồi, cả làng hãy nhắm mắt lại…”") + " "}</p>
      {steps.map((step) => {
        const hs = holders(step);
        const anyAlive = hs.some((s) => isAlive(game, s));
        const apprentice = step.id === "seer" && hs.some((s) => roles[String(s)] === "apprentice");
        const lead = ROLES[apprentice ? "apprentice" : step.roles[0]];
        const isSeer = (s: number) => NIGHT_STEPS.some((candidate) => candidate.id === "seer" && nightHolders(game, roles, candidate).includes(s));
        const pk = nightChoice.picks[step.id] ?? [];
        const pack = step.id === "wolf" || step.id === "wolfmeet";
        return (
          <div key={step.id} className={`step ${anyAlive ? "" : "skip"}`}>
            <div className="row between">
              <b>
                {pack ? t("🐺 Bầy Sói") : `${lead.icon} ${t(lead.name)}`}
                {step.id === "wolfmeet" ? t(" — nhận mặt") : ""}
              </b>
              <span className="small muted">{hs.map((s) => nm(s)).join(", ")}</span>
            </div>
            {!anyAlive && <div className="small warn">{t("Đã chết — vẫn gọi giả vài giây để giữ bí mật.")}</div>}
            <p className="call">“{apprentice ? t(step.call).replaceAll(t("Tiên tri"), t("Tiên tri tập sự")) : t(step.call)}”</p>
            {step.reminder && <div className="rem">⚠️ {t(step.reminder)}</div>}

            {anyAlive && step.action === "cupid" && <CupidControl game={game} alive={alive} nm={nm} update={update} />}

            {anyAlive && step.action === "guard" && (
              <>
                <SeatSelect value={nightChoice.guard} onChange={(v) => setT({ guard: v })} options={alive} nm={nm} placeholder={t("— bảo vệ ai —")} />
                {guardBad && <div className="error">{t("Sai luật: đêm trước đã bảo vệ") + " "}{nm(nightChoice.guard)}{t(". Mời Bảo vệ chọn người khác.")}</div>}
                {game.guardLast != null && <div className="small muted step-detail">{t("Đêm trước:") + " "}{nm(game.guardLast)}</div>}
              </>
            )}

            {anyAlive && step.action === "wolfKill" && (
              <div className="stack">
                {aliveRole("littlegirl") && <div className="rem">{t("👧 Có Cô bé đang hé mắt — để ý xem Sói có bắt được không (vai tự xử lý).")}</div>}
                {wolfChiefSeat(game, roles) != null && <p className="small muted">{t("Sói Trùm chốt đúng một mục tiêu cho bầy.")}</p>}
                <SeatSelect value={nightChoice.wolf} onChange={(v) => setT({ wolf: v, wolf2: nightChoice.wolf2 === v || v == null ? null : nightChoice.wolf2, save: false, curse: false })} options={alive} nm={nm} placeholder={t("— Sói cắn ai —")} />
                {canSecondWolfBite(game, roles) && (
                  <SeatSelect value={nightChoice.wolf2} onChange={(v) => setT({ wolf2: v })} options={alive.filter((s) => s !== nightChoice.wolf)} nm={nm} placeholder={t("— nạn nhân thứ 2 (Sói con) —")} disabled={nightChoice.wolf == null} />
                )}
                {aliveRole("alphawolf") && !game.alphaUsed && (
                  <label className="row">
                    <input type="checkbox" checked={nightChoice.curse} disabled={nightChoice.wolf == null || isWolfSeat(game, roles, nightChoice.wolf)} onChange={(e) => setT({ curse: e.target.checked })} style={{ width: 22, height: 22 }} />
                    <span>{t("🌑 Sói nguyền dùng lời nguyền (nạn nhân hoá Sói thay vì chết)")}</span>
                  </label>
                )}
              </div>
            )}

            {anyAlive && step.action === "seer" && (
              <>
                <SeatSelect value={pk[0]} onChange={(v) => setPick(step.id, 0, v)} options={alive} nm={nm} placeholder="— soi ai —" />
                {pk[0] != null && (
                  <Verdict yes={seerSeesWolf(game, roles, pk[0])} text={`${nm(pk[0])}: ${seerSeesWolf(game, roles, pk[0]) ? t("👍 LÀ SÓI") : t("👎 Không phải Sói")}`} />
                )}
              </>
            )}

            {anyAlive && step.action === "isSeer" && (
              <>
                <SeatSelect value={pk[0]} onChange={(v) => setPick(step.id, 0, v)} options={alive} nm={nm} placeholder="— xem ai —" />
                {pk[0] != null && (
                  <Verdict yes={isSeer(pk[0])} text={`${nm(pk[0])}: ${isSeer(pk[0]) ? t("👍 LÀ Tiên tri") : t("👎 Không phải Tiên tri")}`} />
                )}
              </>
            )}

            {anyAlive && step.action === "fox" &&
              (game.foxLost ? (
                <div className="small muted">{t("Cáo đã mất năng lực — gọi giả.")}</div>
              ) : (
                <>
                  <SeatSelect value={pk[0]} onChange={(v) => setPick(step.id, 0, v)} options={alive} nm={nm} placeholder={t("— đánh hơi ai —")} />
                  {pk[0] != null && (
                    <Verdict
                      yes={foxSmells(game, roles, pk[0])}
                      text={`${[pk[0], ...aliveNeighbors(game, roles, pk[0])].map((s) => nm(s)).join(", ")}: ${foxSmells(game, roles, pk[0]) ? t("👍 CÓ Sói") : t("👎 Không có Sói (Cáo mất năng lực)")}`}
                    />
                  )}
                </>
              ))}

            {anyAlive && step.action === "medium" &&
              (dead.length ? (
                <>
                  <SeatSelect value={pk[0]} onChange={(v) => setPick(step.id, 0, v)} options={dead} nm={nm} placeholder={t("— hỏi linh hồn nào —")} />
                  {pk[0] != null && (
                    <Verdict yes={isWolfSeat(game, roles, pk[0])} text={`${nm(pk[0])}: ${isWolfSeat(game, roles, pk[0]) ? t("👍 LÀ SÓI") : t("👎 Không phải Sói")}`} />
                  )}
                </>
              ) : (
                <div className="small muted">{t("Chưa có ai chết — gọi giả.")}</div>
              ))}

            {anyAlive && step.action === "witch" && (
              <div className="stack">
                <div className="small">{t("Người bị cắn đêm nay:") + " "}<b>{nightChoice.wolf != null ? nm(nightChoice.wolf) : t("chưa chọn")}</b>
                </div>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={nightChoice.save}
                    disabled={game.witchSaveUsed || nightChoice.wolf == null}
                    onChange={(e) => setT({ save: e.target.checked })}
                    style={{ width: 22, height: 22 }}
                  />
                  <span>{t("💚 Dùng bình cứu") + " "}{game.witchSaveUsed && <span className="tag">{t("đã dùng")}</span>}</span>
                </label>
                <SeatSelect
                  value={nightChoice.poison}
                  onChange={(v) => setT({ poison: v })}
                  options={alive}
                  nm={nm}
                  placeholder={game.witchPoisonUsed ? t("Bình độc đã dùng") : t("— không dùng bình độc —")}
                  disabled={game.witchPoisonUsed}
                />
              </div>
            )}

            {anyAlive && step.action === "kill" && (
              <SeatSelect
                value={pk[0]}
                onChange={(v) => setPick(step.id, 0, v)}
                options={step.id === "whitewolf" ? alive.filter((s) => isWolfSeat(game, roles, s) && roles[String(s)] !== "whitewolf") : alive.filter((s) => !hasRolePower(game, roles, s, "serialkiller"))}
                nm={nm}
                placeholder={t("— không giết ai —")}
              />
            )}

            {anyAlive && step.action === "charm" && (
              <div className="stack">
                {[0, 1].map((idx) => (
                  <SeatSelect
                    key={idx}
                    value={pk[idx]}
                    onChange={(v) => setPick(step.id, idx, v)}
                    options={alive.filter((s) => !hasRolePower(game, roles, s, "piper") && !game.charmed.includes(s) && (idx === 0 || s !== pk[0]))}
                    nm={nm}
                    placeholder={t(`— người bị bùa thứ ${idx + 1} —`)}
                    disabled={idx === 1 && pk[0] == null}
                  />
                ))}
                {game.charmed.length > 0 && <div className="small muted">{t("Đã bị bùa:") + " "}{game.charmed.map((s) => nm(s)).join(", ")}</div>}
              </div>
            )}
          </div>
        );
      })}
      <button className="btn primary block" disabled={guardBad} onClick={resolve}>{t("Tính kết quả đêm") + " "}</button>
    </div>
  );
}

function CupidControl({ game, alive, nm, update }: { game: Game; alive: number[]; nm: Nm; update: Update }) {
  const t = useTranslate();
  const [a, setA] = useState<number | null>(game.lovers?.[0] ?? null);
  const [b, setB] = useState<number | null>(game.lovers?.[1] ?? null);
  if (game.lovers) return <div className="ok">{t("💘 Đã ghép:") + " "}{nm(game.lovers[0])} ❤ {nm(game.lovers[1])}</div>;
  return (
    <div className="stack">
      <SeatSelect value={a} onChange={(s) => { setA(s); if (s === b) setB(null); }} options={alive} nm={nm} placeholder={t("— người thứ nhất —")} />
      <SeatSelect value={b} onChange={setB} options={alive.filter((s) => s !== a)} nm={nm} placeholder={t("— người thứ hai —")} />
      <button
        className="btn sm"
        disabled={a == null || b == null || a === b}
        onClick={() => {
          if (a == null || b == null || a === b) return;
          update((g) => g.lovers || !isAlive(g, a) || !isAlive(g, b) ? g
            : addLog({ ...g, lovers: [a, b] }, `💘 Cupid ghép đôi ${nm(a)} ❤ ${nm(b)}`));
        }}
      >{t("Ghép đôi") + " "}</button>
    </div>
  );
}

function DayControl({ roles, seatNums, game, update, nm, withWinner, logDeaths }: Ctx) {
  const t = useTranslate();
  const alive = seatNums.filter((s) => isAlive(game, s));
  const [vote, setVote] = useState<number | null>(null);
  const voted = game.dayVoteDone;
  const noVote = game.revealed.filter((s) => hasRolePower(game, roles, s, "idiot") && isAlive(game, s));
  const has = (id: RoleId) => alive.some((s) => hasRolePower(game, roles, s, id));

  return (
    <div className="card stack">
      <div className="row between">
        <h1 className="phase"><Sun aria-hidden="true" /> {t(phaseLabel(game.phase))}</h1>
        <span className="tag">{alive.length}{" " + t("người sống")}</span>
      </div>
      <p className="call" style={{ fontStyle: "italic" }}>{t("“Trời sáng rồi, cả làng hãy thức dậy.”")}</p>
      {game.announce && <div className="warn" style={{ fontSize: "1.05rem" }}>📢 {t(game.announce)}</div>}
      <p className="small muted">{t("Mời mọi người thảo luận, đề cử rồi bỏ phiếu. Người chết không được nói.") + " "}</p>
      {noVote.length > 0 && <div className="rem">{t("🤪 Không được bỏ phiếu:") + " "}{noVote.map((s) => nm(s)).join(", ")}</div>}
      {has("mayor") && <div className="rem">{t("🎖️ Có Trưởng làng: phiếu của Trưởng làng tính x2.")}</div>}
      {has("scapegoat") && <div className="rem">{t("🐐 Hoà phiếu → chọn Kẻ thế mạng ở ô bên dưới.")}</div>}
      <h3>{t("Kết quả bỏ phiếu")}</h3>
      {voted && <p className="ok" role="status">{t("Đã chốt kết quả bỏ phiếu.")}</p>}
      <SeatSelect value={vote} onChange={setVote} options={alive} nm={nm} placeholder={t("— người bị treo cổ —")} disabled={voted} />
      <div className="row">
        <button
          className="btn danger grow"
          disabled={vote == null || !alive.includes(vote) || voted}
          onClick={() => {
            if (vote == null) return;
            update((g) => {
              if (g.dayVoteDone || g.pendingHunter || g.winner || !isAlive(g, vote)) return g;
              let next = addLog({ ...g, dayVoteDone: true }, `🗳️ Làng treo cổ ${nm(vote)}`);
              const r = hang(next, roles, vote);
              next = r.g;
              if (r.note) next = addLog(next, r.note);
              next = logDeaths(next, r.died);
              if (r.winner) return addLog({ ...next, winner: r.winner }, r.winner, "win");
              return withWinner(next);
            });
          }}
        >{t("Treo cổ") + " "}</button>
        <button
          className="btn grow"
          disabled={voted}
          onClick={() => {
            update((g) => g.dayVoteDone || g.pendingHunter || g.winner ? g : addLog({ ...g, dayVoteDone: true }, "🗳️ Không ai bị treo cổ"));
          }}
        >{t("Không treo ai") + " "}</button>
      </div>
      <button className="btn primary block" disabled={!voted || game.pendingHunter} onClick={() => update((g) => startNight(g))}>{t("Sang đêm") + " "}{game.phase.n + 1}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
function LogTab({ game, update }: { game: Game; update: Update }) {
  const t = useTranslate();
  const [text, setText] = useState("");
  const add = () => {
    const v = text.trim();
    if (!v) return;
    update((g) => addLog(g, v, "note"));
    setText("");
  };
  const entries = [...game.log].reverse();
  return (
    <>
      <div className="card stack">
        <label htmlFor="game-note">{t("Ghi chú ván")}</label>
        <textarea id="game-note" value={text} placeholder={t(`Ghi chú ${t(phaseLabel(game.phase))}… (ai nói gì, ai nghi ai)`)} onChange={(e) => setText(e.target.value)} />
        <button className="btn block" onClick={add} disabled={!text.trim()}>{t("Thêm ghi chú") + " "}</button>
      </div>
      <div className="card">
        {entries.length === 0 && <p className="muted">{t("Chưa có sự kiện nào.")}</p>}
        <ul className="log">
          {entries.map((e) => (
            <li key={e.id} className={e.kind ?? ""}>
              <span className="ph">{t(e.phase)}</span>
              <span className="tx">{e.kind === "note" ? e.text : t(e.text)}</span>
              {e.kind === "note" && (
                <button
                  className="x"
                  aria-label={t("Xoá ghi chú")}
                  onClick={() => confirm(t("Xoá ghi chú này?")) && update((g) => ({ ...g, log: g.log.filter((x) => x.id !== e.id) }))}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function RulesTab({ present }: { present: Set<RoleId> }) {
  const t = useTranslate();
  return (
    <>
      {GENERAL_RULES.map((sec) => (
        <div className="card" key={t(sec.title)}>
          <h3>{t(sec.title)}</h3>
          <ul className="rules">
            {sec.items.map((i) => (
              <li key={i}>{t(i)}</li>
            ))}
          </ul>
        </div>
      ))}
      {(["village", "wolf", "solo"] as Team[]).map((team) => (
        <div className="card" key={team}>
          <h3>{t(TEAM_LABEL[team])}</h3>
          {ROLE_ORDER.filter((id) => ROLES[id].team === team)
            .sort((a, b) => Number(present.has(b)) - Number(present.has(a)))
            .map((id) => {
              const r = ROLES[id];
              return (
                <details key={id} open={present.has(id)}>
                  <summary>
                    {r.icon} {t(r.name)} {present.has(id) && <span className="tag gold">{t("trong ván")}</span>}
                    {!r.auto && <span className="tag">{t("tự xử lý")}</span>}
                  </summary>
                  <p className="small">{t(r.short)}</p>
                  <ul className="rules small">
                    {r.rules.map((x) => (
                      <li key={x}>{t(x)}</li>
                    ))}
                  </ul>
                </details>
              );
            })}
        </div>
      ))}
    </>
  );
}
