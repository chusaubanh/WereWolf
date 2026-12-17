"use client";
import { winnerText } from "@/lib/translate";
import { RoleIcon } from "@/components/RoleIcon";
import { useTranslate } from "@/components/Language";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import QRCode from "qrcode";
import * as Tabs from "@radix-ui/react-tabs";
import { BookOpen, ClipboardList, Copy, Moon, Sun, UsersRound } from "lucide-react";
import { SeatTable } from "@/components/SeatTable";
import { SiteNav } from "@/components/SiteNav";
import { GameHud, GameShell } from "@/components/GameHud";
import { ManualHost } from "@/components/ManualHost";
import { FinishedGame } from "@/components/FinishedGame";
import { DeckBuilder } from "@/components/DeckBuilder";
import { toHostHudState } from "@/lib/hud";
import type { DayDecision, DayDraft, DayReview } from "@/lib/manual-day";
import type { FinishedGameSnapshot } from "@/lib/recap";
import { isPublishedChronicle } from "@/lib/chronicle";
import type { LobbyDeck } from "@/lib/deck";
import type {
  ManualNightDraft,
  ManualNightPreview,
  ManualOverrideInput,
  OverrideReview,
  PublicGameState,
} from "@/lib/manual";
import type { ConsoleCommand, ConsoleProjection } from "@/lib/manual-console";
import { HostAccess, type HostAccessState } from "@/components/HostAccess";
import { RecoverHost } from "@/components/RecoverHost";
import { api, ApiError, clearHostData, hostKey, isAbort, outcomeOf, readHostStorage, safeGet, safeSet, usePoll, writeHostStorage, type PollOutcome, type Realtime } from "@/lib/client";
import type { SaveState } from "@/components/GameHud";
import {
  GENERAL_RULES,
  MAX_PLAYERS,
  NIGHT_STEPS,
  ROLE_ORDER,
  ROLES,
  TEAM_LABEL,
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
  lobbyDeck?: LobbyDeck;
}
type Seats = Record<string, string>;
type Game = GameState;
type Progress = { gameNo: number; revision: number; game: Game; dirty: boolean };
type Update = (fn: (g: Game) => Game) => void;
type Nm = (s: number | null | undefined) => string;
const NOT_HOST = "Chỉ quản trò mới làm được việc này.";
const CONFLICT = "Phòng đã thay đổi từ nơi khác. Đã tải lại bản mới nhất, hãy kiểm tra rồi làm lại thao tác.";
const GONE = "Phòng này không còn nữa. Hãy tạo phòng mới, mã cũ không dùng lại được.";
// An action whose outcome is unknown, kept byte for byte (opId included) so a retry is the same request.
type Pending = Record<string, unknown> & { gameNo?: number; gameRevision?: number };

export default function HostPage() {
  const code = String(useParams<{ code: string }>().code).toUpperCase();
  return <HostRoom key={code} code={code} />;
}

function HostRoom({ code }: { code: string }) {
  const t = useTranslate();
  const [token, setToken] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomMeta | null>(null);
  const [seats, setSeats] = useState<Seats>({});
  const [game, setGame] = useState<Game | null>(null);
  const [legacyGuided, setLegacyGuided] = useState(false);
  const [manualV2, setManualV2] = useState(false);
  const [manualDraft, setManualDraft] = useState<ManualNightDraft | null>(null);
  const [nightConsole, setNightConsole] = useState<ConsoleProjection | null>(null);
  const [nightReview, setNightReview] = useState<ManualNightPreview | null>(null);
  const [retryConsole, setRetryConsole] = useState<Parameters<typeof sendConsole>[0] | null>(null);
  const manualInFlight = useRef(false);
  const [dayDraft, setDayDraft] = useState<DayDraft | null>(null);
  const [publicState, setPublicState] = useState<PublicGameState | null>(null);
  const [finished, setFinished] = useState<FinishedGameSnapshot | null>(null);
  const [finishReview, setFinishReview] = useState<FinishedGameSnapshot | null>(null);
  const [manualBusy, setManualBusy] = useState(false);
  const [gameRevision, setGameRevision] = useState(0);
  const [realtime, setRealtime] = useState<Realtime>();
  const [err, setErr] = useState("");
  const [fatal, setFatal] = useState("");
  const progress = useRef<Progress | null>(null);
  const saving = useRef(false);
  const request = useRef(0);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "error" | "conflict">("saved");
  const [access, setAccess] = useState<HostAccessState>({ configured: false, transferExpiresAt: null, clockOffset: 0 });
  const [lost, setLost] = useState(false);
  const lostRef = useRef(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [conflict, setConflict] = useState(false);
  const [otherTab, setOtherTab] = useState(false);
  const loadFailed = useRef(false);
  const roomRef = useRef<RoomMeta | null>(null);

  // Another device took over (or the token no longer works): drop every private thing this screen holds.
  const dropPrivateState = useCallback(() => {
    request.current++;
    progress.current = null;
    manualInFlight.current = false;
    clearHostData(code);
    setToken("");
    setRoom(null);
    setSeats({});
    setGame(null);
    setManualDraft(null);
    setNightConsole(null);
    setNightReview(null);
    setRetryConsole(null);
    setDayDraft(null);
    setPublicState(null);
    setFinished(null);
    setFinishReview(null);
    setRealtime(undefined);
    setManualBusy(false);
    setErr("");
    setFatal("");
    setPending(null);
    setConflict(false);
  }, [code]);
  const loseAuthority = useCallback(() => {
    if (lostRef.current) return;
    lostRef.current = true;
    dropPrivateState();
    setLost(true);
  }, [dropPrivateState]);
  // The room is gone (expired or never existed): nothing private stays, and the code is never reused.
  const loseRoom = useCallback(() => {
    dropPrivateState();
    setFatal(GONE);
  }, [dropPrivateState]);
  const checkAuthority = (error: unknown) => {
    if (error instanceof ApiError && error.status === 403 && error.message === NOT_HOST) loseAuthority();
  };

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
      checkAuthority(e);
      setSaveStatus(e instanceof ApiError && e.status === 409 ? "conflict" : "error");
      setErr("Chưa lưu lên máy chủ: " + (e as Error).message);
    } finally {
      saving.current = false;
    }
  }, [token, code, loseAuthority]);

  useEffect(() => {
    const t = readHostStorage(hostKey(code));
    setToken(t ?? "");
    if (t) writeHostStorage("masoi:lastHost", code);
  }, [code]);

  const load = useCallback(
    async (reloadGame = false, signal?: AbortSignal): Promise<PollOutcome> => {
      if (!token || lostRef.current) return;
      const id = ++request.current;
      try {
        const r = await api<{
          as: string;
          room: RoomMeta;
          seats: Seats;
          game: Game | null;
          gameRevision: number;
          legacyGuided?: true;
          manualV2?: boolean;
          manualDraft?: ManualNightDraft | null;
          nightConsole?: ConsoleProjection;
          nightReview?: ManualNightPreview;
          dayDraft?: DayDraft;
          publicState?: PublicGameState | null;
          finished?: FinishedGameSnapshot;
          finishReview?: FinishedGameSnapshot;
          serverNow: number;
          realtime?: Realtime;
          recovery?: { configured: boolean };
          transfer?: { expiresAt: number } | null;
        }>(
          "GET",
          token,
          undefined,
          `?code=${code}&game=1`,
          signal,
        );
        if (id !== request.current) return;
        if (r.as !== "host") return void loseAuthority();
        setAccess({ configured: Boolean(r.recovery?.configured), transferExpiresAt: r.transfer?.expiresAt ?? null, clockOffset: r.serverNow - Date.now() });
        setRoom(r.room);
        setSeats(r.seats);
        setRealtime(r.realtime);
        setLegacyGuided(Boolean(r.legacyGuided));
        setManualV2(Boolean(r.manualV2));
        setNightConsole(r.nightConsole ?? null);
        setNightReview(r.nightReview ?? null);
        setGameRevision(r.gameRevision);
        setDayDraft(r.dayDraft ?? null);
        setPublicState(r.publicState ?? null);
        setFinished((previous) => {
          if (isPublishedChronicle(previous) && (r.room.status === "lobby" || r.room.gameNo > previous.gameNo)) return previous;
          return r.finished?.gameNo === r.room.gameNo ? r.finished : null;
        });
        setFinishReview(r.finishReview?.gameNo === r.room.gameNo ? r.finishReview : null);
        if (r.manualV2 && r.game) {
          progress.current = null;
          setGame(normalize(r.game));
          setManualDraft(r.manualDraft ?? null);
          setSaveStatus("saved");
        } else if (r.legacyGuided) {
          progress.current = null;
          setManualDraft(null);
          setGame(null);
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
        if (loadFailed.current) { loadFailed.current = false; setErr(""); }
        return true;
      } catch (e) {
        if (isAbort(e) || id !== request.current) return;
        const outcome = outcomeOf(e);
        if (e instanceof ApiError && e.status === 404) { loseRoom(); return true; }
        // While offline the status says so; the red banner is for answers the server actually gave.
        if (outcome === true || !roomRef.current) { loadFailed.current = true; setErr((e as Error).message); }
        return outcome;
      }
    },
    [token, code, save, loseAuthority, loseRoom],
  );

  useEffect(() => {
    void load();
  }, [load]);

  roomRef.current = room;
  const poll = useCallback((signal: AbortSignal) => load(false, signal), [load]);
  const pollMs = !token || fatal ? null : room?.status === "lobby" || manualV2 ? 2500 : null;
  const sync = usePoll(poll, pollMs, undefined, token && !fatal ? realtime : undefined, false, `${code}:${token}:${fatal ? 1 : 0}`);

  // A snapshot that moved past the unknown action settles the question.
  useEffect(() => {
    if (pending && (pending.gameRevision !== gameRevision || pending.gameNo !== room?.gameNo)) setPending(null);
  }, [pending, gameRevision, room?.gameNo]);

  // Same-token tabs: UX hint only. Arbitration stays with the server's revisions.
  useEffect(() => {
    if (!token || typeof BroadcastChannel === "undefined") return;
    const me = crypto.randomUUID();
    const peers = new Set<string>();
    const channel = new BroadcastChannel(`masoi-host-${code}`);
    channel.onmessage = ({ data }) => {
      if (!data || data.from === me) return;
      if (data.type === "bye") peers.delete(data.from);
      else peers.add(data.from);
      if (data.type === "hello") channel.postMessage({ type: "here", from: me });
      setOtherTab(peers.size > 0);
    };
    const bye = () => channel.postMessage({ type: "bye", from: me });
    channel.postMessage({ type: "hello", from: me });
    window.addEventListener("pagehide", bye);
    return () => {
      bye();
      window.removeEventListener("pagehide", bye);
      channel.close();
    };
  }, [code, token]);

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
      checkAuthority(e);
      setErr((e as Error).message);
      await load();
      return false;
    }
  }

  async function deckRequest<T>(body: Record<string, unknown>, retry = false): Promise<T> {
    const payload = { code, gameNo: room?.gameNo, ...body };
    const send = () => api<T>("POST", token ?? "", payload);
    try {
      const result = await send().catch(async (error: unknown) => {
        if (!retry || (error instanceof ApiError && error.status < 500)) throw error;
        await load();
        return send();
      });
      if (body.action === "deal" || body.action === "updateDeck") await load();
      return result;
    } catch (error) {
      checkAuthority(error);
      await load();
      throw error;
    }
  }

  async function reset() {
    if (confirm(t("Kết thúc ván này và quay về sảnh? Người chơi giữ nguyên ghế."))) await act({ action: "reset" });
  }

  async function rematch() {
    if (!confirm(t("Về sảnh chơi ván mới? Tổng kết ván này sẽ đóng. Mọi người giữ nguyên ghế và mã phòng."))) return;
    const result = await manualPost<{ ok: boolean }>({ action: "rematch", opId: `rematch-${gameRevision}` }, true);
    if (result) {
      setFinished(null);
      await load(true);
    }
  }

  // Mutations that carry an opId (publish, start night, override, rematch) may be replayed: the server answers a repeated opId with the stored result.
  async function manualPost<T>(body: Record<string, unknown>, retryPublication = false, resend?: Pending): Promise<T | null> {
    if (!token || !room || manualInFlight.current) return null;
    manualInFlight.current = true;
    setManualBusy(true);
    setErr("");
    setConflict(false);
    const payload: Pending = resend ?? { code, gameNo: room.gameNo, gameRevision, ...body };
    const send = () => api<T>("POST", token, payload);
    try {
      const res = await send().catch(async (error: unknown) => {
        if (!retryPublication || (error instanceof ApiError && error.status < 500)) throw error;
        setPending(payload); // outcome unknown until the server says so; the same payload and opId are all that is ever re-sent
        await load(true);
        return send();
      });
      ++request.current;
      setPending(null);
      return res;
    } catch (e) {
      checkAuthority(e);
      const definite = e instanceof ApiError && e.status < 500;
      if (definite) setPending(null);
      if (e instanceof ApiError && e.status === 409) { setConflict(true); setErr(CONFLICT); }
      else if (definite || !retryPublication) setErr((e as Error).message);
      await load(true);
      return null;
    } finally {
      manualInFlight.current = false;
      setManualBusy(false);
    }
  }

  async function retryPending() {
    if (!pending) return;
    if (await manualPost<unknown>({}, true, pending)) {
      if (pending.action === "rematch") setFinished(null);
      await load(true);
    }
  }

  async function sendConsole(payload: { gameNo: number; gameRevision: number; draftRevision: number; opId: string; command: ConsoleCommand }) {
    if (!token || manualInFlight.current) return false;
    manualInFlight.current = true;
    setManualBusy(true);
    setErr("");
    setConflict(false);
    const send = () => api<{ draft: ManualNightDraft; console: ConsoleProjection }>("POST", token, { code, action: "manualConsole", ...payload });
    try {
      const res = await send().catch(async (error: unknown) => {
        if (error instanceof ApiError && error.status < 500) throw error;
        await load(true);
        return send();
      });
      ++request.current;
      setManualDraft(res.draft);
      setNightConsole(res.console);
      setNightReview(null);
      setRetryConsole(null);
      return true;
    } catch (error) {
      checkAuthority(error);
      const uncertain = !(error instanceof ApiError) || error.status >= 500;
      setRetryConsole(uncertain ? payload : null);
      if (error instanceof ApiError && error.status === 409) { setConflict(true); setErr(CONFLICT); }
      else if (!uncertain) setErr((error as Error).message);
      await load(true);
      return false;
    } finally {
      manualInFlight.current = false;
      setManualBusy(false);
    }
  }

  async function handleManualRecord(command: ConsoleCommand) {
    if (!manualDraft || !room || retryConsole) return false;
    return sendConsole({ gameNo: room.gameNo, gameRevision, draftRevision: manualDraft.revision,
      opId: crypto.randomUUID?.() ?? String(Date.now()), command });
  }

  async function handleManualPreview(allowIncomplete: boolean): Promise<ManualNightPreview | null> {
    if (!manualDraft) return null;
    const res = await manualPost<{ preview: ManualNightPreview; draft: ManualNightDraft }>({
      action: "manualPreviewNight",
      draftRevision: manualDraft.revision,
      allowIncomplete,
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
    }, true);
    if (res?.game) {
      setGame(normalize(res.game));
      setGameRevision(res.gameRevision);
      setPublicState(res.publicState);
      setManualDraft(null);
      setNightConsole(null);
      setNightReview(null);
      if (res.game.winner) await load(true);
    }
  }

  async function handleSaveDay(decision: DayDecision, revision: number) {
    const res = await manualPost<{ draft: DayDraft }>({
      action: "manualSaveDay",
      draftRevision: revision,
      decision,
    });
    if (res) setDayDraft(res.draft);
    return res?.draft ?? null;
  }

  async function handleDayPreview(input: { draftRevision: number } | { seat: number | null }) {
    const res = await manualPost<{ review: DayReview }>({
      action: "seat" in input ? "manualPreviewHunter" : "manualPreviewDay",
      ...input,
    });
    return res?.review ?? null;
  }

  async function handleDayPublish(kind: "day" | "hunter" | "finish", review?: DayReview) {
    const action = { day: "manualPublishDay", hunter: "manualResolveHunter", finish: "manualPublishFinish" }[kind];
    const res = await manualPost<{ game: Game; gameRevision: number; dayDraft: DayDraft | null; publicState: PublicGameState; finished?: FinishedGameSnapshot }>({
      action,
      opId: review?.reference ?? `finish-${gameRevision}`,
      ...(review && { reference: review.reference, seat: review.seat, draftRevision: review.draftRevision }),
    }, true);
    if (res?.game) {
      setGame(normalize(res.game));
      setGameRevision(res.gameRevision);
      setPublicState(res.publicState);
      setDayDraft(res.dayDraft);
      if (res.finished) {
        setFinished(res.finished);
        setFinishReview(null);
      } else if (res.game.winner) {
        await load(true);
      }
    }
  }

  async function handleManualStartNight() {
    const opId = crypto.randomUUID?.() ?? String(Date.now());
    const res = await manualPost<{ game: Game; gameRevision: number; draft: ManualNightDraft; publicState: PublicGameState }>({
      action: "manualStartNight",
      opId,
    }, true);
    if (res?.game) {
      setGame(normalize(res.game));
      setGameRevision(res.gameRevision);
      setManualDraft(res.draft);
      setPublicState(res.publicState);
      await load(true);
    }
  }

  async function handlePreviewOverride(override: ManualOverrideInput) {
    const result = await manualPost<{ review: OverrideReview }>({ action: "manualPreviewOverride", override });
    return result?.review ?? null;
  }

  async function handleManualOverride(override: ManualOverrideInput, reference: string): Promise<boolean> {
    const opId = crypto.randomUUID?.() ?? String(Date.now());
    const res = await manualPost<{ game: Game; gameRevision: number; publicState: PublicGameState | null; draft?: ManualNightDraft | null }>({
      action: "manualOverride",
      override,
      reference,
      opId,
    }, true);
    if (res?.game) {
      setGame(normalize(res.game));
      setGameRevision(res.gameRevision);
      if (res.draft !== undefined) setManualDraft(res.draft);
      if (res.publicState) setPublicState(res.publicState);
      await load(true);
      return true;
    }
    return false;
  }

  if (token === null) return <SiteNav roomContext={t("Sổ tay quản trò")} />;
  if (!token || fatal)
    return (
      <>
        <SiteNav roomContext={t(`Phòng ${code}`)} />
        <section className="lost-authority" aria-label={t(`Phòng ${code}`)}>
          <div className="error" role={lost ? "alert" : undefined}>
            {t(fatal || (lost ? `Máy này đã mất quyền quản trò của phòng ${code}.` : `Máy này không giữ quyền quản trò của phòng ${code}. Hãy mở bằng máy đã tạo phòng hoặc tạo phòng mới.`))}
          </div>
          {!fatal && <>
            <h2>{t("Khôi phục quyền quản trò")}</h2>
            <RecoverHost key={code} initialRoom={code} onClaimed={() => window.location.assign(`/host/${code}`)} />
          </>}
          {fatal && <a className="btn primary block" href="/play">{t("Tạo phòng mới")}</a>}
          <a className="btn block" href="/">{t("Về trang chủ")}</a>
        </section>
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
  });

  const offline = sync.connection === "offline" || sync.connection === "reconnecting";
  const saveState: SaveState = pending || retryConsole || saveStatus === "error" ? "unknown"
    : conflict || saveStatus === "conflict" ? "resync"
      : manualBusy || saveStatus === "saving" ? "saving" : "saved";
  // While the outcome of an action is open or the server cannot be reached, nothing new may be sent.
  const locked = offline || saveState === "unknown";
  const connState = sync.connection === "offline" ? "error" : sync.connection === "reconnecting" ? "reconnecting" : "connected";
  const syncText = sync.slow ? t("Cập nhật chậm (không có kết nối trực tiếp)") : undefined;

  return (
    <GameShell hud={hostHud}>
      <GameHud
        code={code}
        role="host"
        hud={hostHud}
        connection={connState}
        syncLabel={syncText}
        save={saveState}
      />
      {offline && <div className="warn notice" role="status">{t("Mất kết nối. Đang hiển thị dữ liệu lần cuối đã xác nhận.")} {t("Dữ liệu có thể đã cũ")}</div>}
      {otherTab && <div className="warn notice" role="status">{t("Phòng đang mở ở tab khác. Thao tác ở một tab để tránh xung đột.")}</div>}
      {pending && !retryConsole && <div className="warn notice" role="status">
        {t("Chưa chắc thao tác này đã được lưu. Máy chủ chặn xử lý trùng nên gửi lại đúng thao tác này là an toàn.")}
        <button type="button" className="btn" disabled={manualBusy} onClick={() => void retryPending()}>{t("Thử lại")}</button>
      </div>}
      {err && (
        <div className="error notice" role="alert">
          {t(err)}
        </div>
      )}
      {room.status === "dealt" && !legacyGuided && !manualV2 && (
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
      {isPublishedChronicle(finished) && (room.status === "lobby" || room.gameNo > finished.gameNo) ? (
        <FinishedGame key={`finished-${finished.gameNo}`} snapshot={finished} archived onReturn={() => setFinished(null)} />
      ) : room.status === "lobby" ? (
        <fieldset className="net-lock" disabled={locked}><Lobby room={room} seats={seats} act={act} deckRequest={deckRequest} /></fieldset>
      ) : legacyGuided ? (
        <section className="card stack" role="alert">
          <p>{t("Ván này dùng chế độ cũ, hãy tạo ván mới.")}</p>
          <button type="button" className="btn primary" onClick={() => void reset()}>{t("Chơi ván mới")}</button>
        </section>
      ) : manualV2 && finished?.gameNo === room.gameNo && publicState?.status === "finished" ? (
        <FinishedGame key={`finished-${room.gameNo}`} snapshot={finished}>
          <button type="button" className="btn primary" disabled={manualBusy || locked} onClick={() => void rematch()}>{t("Chơi ván mới")}</button>
        </FinishedGame>
      ) : manualV2 && game?.winner && !game.pendingHunter && finishReview?.gameNo === room.gameNo ? (
        <FinishedGame key={`review-${room.gameNo}`} snapshot={finishReview} preview>
          <button type="button" className="btn danger" disabled={manualBusy || locked} onClick={() => void handleDayPublish("finish")}>{t("Công bố kết quả & mở toàn bộ bài")}</button>
        </FinishedGame>
      ) : manualV2 && game && room.roles ? (
        <>
        {retryConsole && <div className="warn notice" role="status">
          {t("Chưa xác nhận được thao tác. Hãy kiểm tra lại kết quả lưu.")}
          <button type="button" className="btn" disabled={manualBusy || offline} onClick={() => void sendConsole(retryConsole)}>{t("Kiểm tra lại thao tác")}</button>
        </div>}
        <ManualHost
          key={room.gameNo}
          gameRevision={gameRevision}
          roles={room.roles}
          seats={seats}
          game={game}
          draft={manualDraft}
          dayDraft={dayDraft}
          publicState={publicState}
          busy={manualBusy || Boolean(retryConsole) || locked}
          nightConsole={nightConsole}
          nightReview={nightReview}
          onRecord={handleManualRecord}
          onPreview={handleManualPreview}
          onPublishNight={handleManualPublishNight}
          onSaveDay={handleSaveDay}
          onDayPreview={handleDayPreview}
          onDayPublish={handleDayPublish}
          onStartNight={handleManualStartNight}
          onPreviewOverride={handlePreviewOverride}
          onOverride={handleManualOverride}
          onReset={() => void reset()}
        />
        </>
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
      {token && <fieldset className="net-lock" disabled={locked}><HostAccess code={code} token={token} state={access} onChanged={() => void load()} onLostAuthority={loseAuthority} /></fieldset>}
    </GameShell>
  );
}

/* ------------------------------------------------------------------ */
function Lobby({
  room,
  seats,
  act,
  deckRequest,
}: {
  room: RoomMeta;
  seats: Seats;
  act: (b: Record<string, unknown>) => Promise<boolean>;
  deckRequest: <T>(b: Record<string, unknown>, retry?: boolean) => Promise<T>;
}) {
  const t = useTranslate();
  const [qr, setQr] = useState("");
  const [url, setUrl] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [rosterOpen, setRosterOpen] = useState(false);
  const seated = room.lobbyDeck?.eligibleSeats ?? 0;

  useEffect(() => {
    const link = `${location.origin}/p/${room.code}`;
    setUrl(link);
    QRCode.toDataURL(link, { margin: 4, width: 360 }).then(setQr).catch(() => {});
  }, [room.code]);

  return (
    <div className="lobby-layout">
      <aside className="match-sidebar stack">
      <section className="card invite-card">
        <div className="stack">
          <div className="match-invite-title">
            <h1>{t("Sảnh chờ")}</h1>
            <span className="roomcode" aria-label={t(`Mã phòng ${room.code}`)}>{room.code}</span>
          </div>
          <div className="match-invite-actions">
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
          </div>
          {copyStatus && <p className="small muted" role="status">{t(copyStatus)}</p>}
          <button type="button" className="btn ghost match-roster-toggle" aria-controls="match-roster-board" aria-expanded={rosterOpen}
            onClick={() => setRosterOpen((open) => !open)}>{t("Bàn chơi")} · {seated}/{room.seatCount}</button>
        </div>
        <div className="qr-slot">{qr && <img className="qr" src={qr} alt={t(`QR vào phòng ${room.code}`)} width={160} height={160} />}</div>
      </section>

      <section className="card lobby-board" id="match-roster-board" data-open={rosterOpen}>
        <div className="row between">
          <h2>{t("Bàn chơi")}</h2>
          <div className="stepper" role="group" aria-label={t("Số ghế quanh bàn")}>
            <button type="button" aria-label={t("Giảm số ghế")} disabled={room.seatCount <= 3} onClick={() => act({ action: "config", seatCount: room.seatCount - 1 })}>−</button>
            <span>{room.seatCount}</span>
            <button type="button" aria-label={t("Tăng số ghế")} disabled={room.seatCount >= MAX_PLAYERS} onClick={() => act({ action: "config", seatCount: room.seatCount + 1 })}>+</button>
          </div>
        </div>
        <p className="small muted">{seated}/{room.seatCount} {t("ghế đã có người")}</p>
        <ol className="match-roster">
          {Array.from({ length: room.seatCount }, (_, index) => {
            const seat = index + 1;
            const name = seats[String(seat)];
            return <li key={seat}>
              <span className="small muted">{seat}</span>
              <span className={name ? "" : "small muted"}>{name || t("Ghế trống")}</span>
              {name && <button className="btn ghost small" type="button" aria-label={t(`Mời "${name}" ra khỏi ghế ${seat}?`)} onClick={() => {
                if (confirm(t(`Mời "${name}" ra khỏi ghế ${seat}?`))) void act({ action: "kick", seat });
              }}>{t("Mời ra")}</button>}
            </li>;
          })}
        </ol>
      </section>
      </aside>

      {room.lobbyDeck && <DeckBuilder key={`${room.code}:${room.gameNo}`} server={room.lobbyDeck} seatCount={room.seatCount} request={deckRequest}
        legacyKey={`masoi:deck:${room.code}:${room.createdAt}`} gameNo={room.gameNo} />}
    </div>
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

      {game.winner && <h1 className="banner" role="status">{winnerText(t(game.winner))}</h1>}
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
                  <RoleIcon id="wolf" /> {wolvesAlive}{" " + t("· khác") + " "}{aliveCount - wolvesAlive}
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
                          <RoleIcon id={r.id} /> {t(r.name)}
                        </span>
                      </div>
                      <div className="row seat-tags">
                        {game.lovers?.includes(s) && <span className="tag gold"><RoleIcon id="cupid" /> {t("Cặp đôi")}</span>}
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
                <RoleIcon id={pack ? "wolf" : lead.id} /> {t(pack ? "Bầy Sói" : lead.name)}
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
                    <RoleIcon id={r.id} /> {t(r.name)} {present.has(id) && <span className="tag gold">{t("trong ván")}</span>}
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
