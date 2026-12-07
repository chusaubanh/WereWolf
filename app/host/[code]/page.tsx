"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import QRCode from "qrcode";
import { BookOpen, ClipboardList, Copy, Moon, Sun, UsersRound } from "lucide-react";
import { Brand, SeatTable } from "@/components/SeatTable";
import { GuidedHost } from "@/components/GuidedRoom";
import { GUIDED_ROLES, type Guided } from "@/lib/guided";
import { api, ApiError, hostKey, safeGet, safeSet, usePoll } from "@/lib/client";
import {
  GENERAL_RULES,
  MAX_PLAYERS,
  NIGHT_STEPS,
  PRESETS,
  ROLE_ORDER,
  ROLES,
  TEAM_LABEL,
  TEAM_SHORT,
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
  type GameState,
  type Roles,
} from "@/lib/game";

interface RoomMeta {
  code: string;
  seatCount: number;
  status: "lobby" | "dealt";
  roles: Roles | null;
  gameNo: number;
}
type Seats = Record<string, string>;
type Game = GameState;
type Progress = { gameNo: number; revision: number; game: Game; dirty: boolean };
type Update = (fn: (g: Game) => Game) => void;
type Nm = (s: number | null | undefined) => string;

export default function HostPage() {
  const code = String(useParams<{ code: string }>().code).toUpperCase();
  const [token, setToken] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomMeta | null>(null);
  const [seats, setSeats] = useState<Seats>({});
  const [game, setGame] = useState<Game | null>(null);
  const [guided, setGuided] = useState<{ state: Guided; serverNow: number } | null>(null);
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
    const t = safeGet(hostKey(code));
    setToken(t ?? "");
    if (t) safeSet("masoi:lastHost", code);
  }, [code]);

  const load = useCallback(
    async (reloadGame = false) => {
      if (!token) return;
      const id = ++request.current;
      try {
        const r = await api<{ as: string; room: RoomMeta; seats: Seats; game: Game | null; gameRevision: number; guided?: Guided; serverNow: number }>(
          "GET",
          token,
          undefined,
          `?code=${code}&game=1`,
        );
        if (id !== request.current) return;
        if (r.as !== "host") return setFatal("Máy này không phải máy quản trò của phòng " + code + ".");
        setRoom(r.room);
        setSeats(r.seats);
        setGuided(r.guided ? { state: r.guided, serverNow: r.serverNow } : null);
        if (r.guided && r.game) {
          progress.current = null;
          setGame(r.game);
        } else if (r.room.status === "lobby") {
          progress.current = null;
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
  usePoll(() => void load(), pollMs);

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
    if (confirm("Kết thúc ván này và quay về sảnh? Người chơi giữ nguyên ghế.")) await act({ action: "reset" });
  }

  if (token === null) return <Brand />;
  if (!token || fatal)
    return (
      <>
        <Brand sub={`Phòng ${code}`} />
        <div className="error">{fatal || "Máy này không giữ quyền quản trò của phòng " + code + ". Hãy mở bằng máy đã tạo phòng hoặc tạo phòng mới."}</div>
        <p />
        <a className="btn block" href="/">Về trang chủ</a>
      </>
    );
  if (!room) return (
    <><Brand sub={`Quản trò · Phòng ${code}`} /><div className="card stack" role="status">
      {err ? <><div className="error">{err}</div><button className="btn" onClick={() => void load()}>Thử tải lại</button></> : "Đang tải phòng…"}
    </div></>
  );

  return (
    <>
      <Brand sub={`Quản trò · Phòng ${code}${room.gameNo ? ` · Ván ${room.gameNo}` : ""}`} />
      {err && (
        <div className="error notice" role="alert">
          {err}
        </div>
      )}
      {room.status === "dealt" && !guided && (
        <div className="sync-status" role="status">
          {saveStatus === "saving" ? "Đang lưu ván…" : saveStatus === "saved" ? "Đã lưu ván" : "Thay đổi đang lưu trên máy này"}
          {saveStatus === "error" && <button type="button" className="btn ghost sm" onClick={() => void save()}>Thử lưu lại</button>}
          {saveStatus === "conflict" && <button type="button" className="btn ghost sm" onClick={() => {
            if (!confirm("Tải bản trên máy chủ và bỏ thay đổi chưa lưu trong màn hình này?")) return;
            setErr("");
            void load(true);
          }}>Tải bản trên máy chủ</button>}
        </div>
      )}
      {room.status === "lobby" ? (
        <Lobby room={room} seats={seats} act={act} />
      ) : guided && game && room.roles ? (
        <GuidedHost key={room.gameNo} state={guided.state} serverNow={guided.serverNow} game={game} seats={seats} roles={room.roles}
          next={(turn) => act({ action: "guidedNext", turn })} reset={() => void reset()} />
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
        <p className="muted">Đang tải ván…</p>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
function Lobby({
  room,
  seats,
  act,
}: {
  room: RoomMeta;
  seats: Seats;
  act: (b: Record<string, unknown>) => Promise<boolean>;
}) {
  const [qr, setQr] = useState("");
  const [url, setUrl] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const seated = Object.keys(seats).length;
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];
  const [custom, setCustom] = useState<Composition | null>(null);
  const comp = custom ?? preset.make(seated);
  const { errors, warnings } = validate(comp, seated);
  const [dealing, setDealing] = useState(false);
  const [guidedMode, setGuidedMode] = useState(true);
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

  // Số người thay đổi: bộ đã chỉnh tay mà lệch tổng thì bù/trừ bằng Dân làng, không được thì về preset.
  useEffect(() => {
    if (!custom) return;
    const diff = seated - total(custom);
    if (diff === 0) return;
    const v = (custom.villager ?? 0) + diff;
    setCustom(v >= 0 ? { ...custom, villager: v } : null);
  }, [seated]); // eslint-disable-line react-hooks/exhaustive-deps

  const setCount = (id: RoleId, d: number) => {
    const next: Composition = { ...comp, [id]: Math.max(0, (comp[id] ?? 0) + d) };
    if (id !== "villager") next.villager = Math.max(0, (next.villager ?? 0) - d);
    if (!next[id]) delete next[id];
    setCustom(next);
  };

  const inDeck = ROLE_ORDER.filter((id) => (comp[id] ?? 0) > 0);
  const notInDeck = (team: Team) => ROLE_ORDER.filter((id) => ROLES[id].team === team && !(comp[id] ?? 0));

  return (
    <div className="lobby-layout">
      <section className="card invite-card paper">
        <div className="stack">
          <h1>Sảnh chờ</h1>
          <p className="muted small">Quét QR hoặc nhập mã để chọn ghế.</p>
          <div className="roomcode" aria-label={`Mã phòng ${room.code}`}>{room.code}</div>
          {url && <input className="invite-link" aria-label="Link vào phòng" type="text" readOnly value={url}
            onFocus={(event) => event.currentTarget.select()} />}
          <button className="btn" disabled={!url} onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopyStatus("Đã sao chép link.");
            } catch {
              setCopyStatus("Chọn ô link để sao chép thủ công.");
            }
          }}><Copy size={17} aria-hidden="true" /> Sao chép link</button>
          {copyStatus && <p className="small muted" role="status">{copyStatus}</p>}
        </div>
        <div className="qr-slot">{qr && <img className="qr" src={qr} alt={`QR vào phòng ${room.code}`} width={160} height={160} />}</div>
      </section>

      <section className="card lobby-board">
        <div className="row between">
          <h2>Bàn chơi</h2>
          <div className="stepper" role="group" aria-label="Số ghế quanh bàn">
            <button type="button" aria-label="Giảm số ghế" disabled={room.seatCount <= 3} onClick={() => act({ action: "config", seatCount: room.seatCount - 1 })}>−</button>
            <span>{room.seatCount}</span>
            <button type="button" aria-label="Tăng số ghế" disabled={room.seatCount >= MAX_PLAYERS} onClick={() => act({ action: "config", seatCount: room.seatCount + 1 })}>+</button>
          </div>
        </div>
        <SeatTable
          count={room.seatCount}
          view={(s) => ({ label: seats[String(s)], taken: !!seats[String(s)] })}
          onSeat={(s) => {
            const nm = seats[String(s)];
            if (nm && confirm(`Mời "${nm}" ra khỏi ghế ${s}?`)) act({ action: "kick", seat: s });
          }}
          disabled={(s) => !seats[String(s)]}
          center={
            <>
              <div className="phase">{seated}/{room.seatCount}</div>
              <div className="small muted">đã ngồi</div>
              <div className="small muted">Chạm tên để mời ra</div>
            </>
          }
        />
      </section>

      <section className="card stack lobby-deck">
        <h2>Chọn bộ bài</h2>
        <div className="chips">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              className={`chip ${p.id === presetId && !custom ? "on" : ""}`}
              aria-pressed={p.id === presetId && !custom}
              onClick={() => {
                setPresetId(p.id);
                safeSet("masoi:preset", p.id);
                setCustom(null);
              }}
            >
              {p.name}
            </button>
          ))}
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          {custom ? `Bộ tự chỉnh (dựa trên “${preset.name}”).` : preset.desc} Bộ vai tự co giãn theo số người đã ngồi.
        </p>
        <hr />
        <div className="row between">
          <h3>Bộ vai cho {seated} người</h3>
          {custom && (
            <button className="btn sm ghost" onClick={() => setCustom(null)}>Về bộ {preset.name}</button>
          )}
        </div>
        <div className="comp">
          {inDeck.map((id) => (
            <RoleCountRow key={id} id={id} n={comp[id] ?? 0} canAdd={Boolean(comp.villager)} onChange={(d) => setCount(id, d)} />
          ))}
        </div>
        {(["village", "wolf", "solo"] as Team[]).map((team) => {
          const rest = notInDeck(team);
          if (!rest.length) return null;
          return (
            <details key={team}>
              <summary>
                + Thêm vai {TEAM_LABEL[team]} ({rest.length})
              </summary>
              <div className="comp" style={{ marginTop: 6 }}>
                {rest.map((id) => (
                  <RoleCountRow key={id} id={id} n={0} canAdd={Boolean(comp.villager)} onChange={(d) => setCount(id, d)} />
                ))}
              </div>
            </details>
          );
        })}
        <div className="row between small">
          <span className="muted">Tổng vai</span>
          <b>{total(comp)} / {seated}</b>
        </div>
        {errors.map((e) => <div key={e} className="error">{e}</div>)}
        {warnings.map((w) => <div key={w} className="warn">{w}</div>)}
        <hr />
        <h3>Cách chơi</h3>
        <label className="row">
          <input type="checkbox" checked={useGuided} disabled={!supportsGuided} onChange={(event) => setGuidedMode(event.target.checked)} />
          Người chơi thao tác trên điện thoại
        </label>
        {!supportsGuided && <p className="small muted">Bộ vai này dùng chế độ quản trò nhập kết quả. Chọn các vai Cổ điển để mở lượt trên điện thoại.</p>}
        {useGuided && <label className="guided-field">Thời gian thảo luận
          <select value={discussionMinutes} onChange={(event) => {
            const minutes = event.target.value === "5" ? 5 : 3;
            setDiscussionMinutes(minutes);
            safeSet("masoi:discussionMinutes", String(minutes));
          }}>
            <option value={3}>3 phút</option>
            <option value={5}>5 phút</option>
          </select>
        </label>}
        <button
          className="btn primary block"
          disabled={errors.length > 0 || dealing}
          onClick={async () => {
            if (!confirm(`Chia vai cho ${seated} người? Sau khi chia sẽ khoá phòng.`)) return;
            setDealing(true);
            await act({ action: "deal", composition: comp, mode: useGuided ? "guided" : "manual", discussionMinutes });
            setDealing(false);
          }}
        >
          {dealing ? "Đang chia…" : "Chia vai ngẫu nhiên"}
        </button>
      </section>
    </div>
  );
}

function RoleCountRow({ id, n, canAdd, onChange }: { id: RoleId; n: number; canAdd: boolean; onChange: (d: number) => void }) {
  const r = ROLES[id];
  return (
    <>
      <div>
        {r.icon} <b>{r.name}</b> <span className={`tag ${r.team}`}>{TEAM_SHORT[r.team]}</span>
        {!r.auto && <span className="tag" title="Quản trò tự xử lý luật của vai này">tự xử lý</span>}
      </div>
      <div className="stepper">
        {id === "villager" ? (
          <span>{n}</span>
        ) : (
          <>
            <button type="button" onClick={() => onChange(-1)} aria-label={`Giảm vai ${r.name}`} disabled={n <= 0}>−</button>
            <span>{n}</span>
            <button type="button" onClick={() => onChange(1)} aria-label={`Thêm vai ${r.name}`} disabled={!canAdd || n >= r.max}>+</button>
          </>
        )}
      </div>
    </>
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
    if (died.some((s) => roles[String(s)] === "wolfcub")) next = addLog(next, "🐾 Sói con chết — đêm tới bầy Sói được cắn 2 người.");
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
      <nav className="tabs" aria-label="Điều khiển ván">
        {([
          ["play", game.phase.kind === "night" ? "Đêm" : "Ngày", game.phase.kind === "night" ? Moon : Sun],
          ["seats", "Ghế", UsersRound],
          ["log", "Nhật ký", ClipboardList],
          ["rules", "Luật", BookOpen],
        ] as const).map(([key, label, Icon]) => (
          <button key={key} type="button" className={tab === key ? "on" : ""} aria-current={tab === key ? "true" : undefined}
            onClick={() => setTab(key)}><Icon size={17} aria-hidden="true" />{label}</button>
        ))}
      </nav>

      {game.winner && <h1 className="banner" role="status">{game.winner}</h1>}
      {tab === "play" && (game.pendingHunter || game.winner) && game.announce && <p className="warn notice">{game.announce}</p>}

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
                <div className="small muted">còn sống</div>
                <div className="small">
                  🐺 {wolvesAlive} · khác {aliveCount - wolvesAlive}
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
                          {r.icon} {r.name}
                        </span>
                      </div>
                      <div className="row" style={{ gap: 4, marginTop: 2 }}>
                        {game.lovers?.includes(s) && <span className="tag gold">💘 cặp đôi</span>}
                        {game.converted.includes(s) && <span className="tag wolf">đã hoá Sói</span>}
                        {game.revealed.includes(s) && <span className="tag gold">đã lật bài</span>}
                        {game.charmed.includes(s) && <span className="tag solo">bị bùa</span>}
                        {!alive && <span className="small muted">{game.dead[String(s)]}</span>}
                      </div>
                    </div>
                    <button
                      className={`btn sm ${alive ? "danger" : ""}`}
                      onClick={() => {
                        if (alive) {
                          if (confirm(`Đánh dấu ${nm(s)} đã chết?`)) update((g) => doKill(g, s, "Quản trò đánh dấu"));
                        } else if (confirm(`Cho ${nm(s)} sống lại (sửa nhầm)?`)) {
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
                      {alive ? "Chết" : "Hồi"}
                    </button>
                    <input
                      type="text"
                      aria-label={`Ghi chú ghế ${s}`}
                      placeholder="Ghi chú…"
                      defaultValue={game.notes[String(s)] ?? ""}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v !== (game.notes[String(s)] ?? "")) update((g) => ({ ...g, notes: { ...g.notes, [String(s)]: v } }));
                      }}
                      style={{ minHeight: 38, fontSize: ".9rem", flexBasis: "100%" }}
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
      <button className="btn ghost block" onClick={onReset}>
        Kết thúc ván · Về sảnh chia ván mới
      </button>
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
  return (
    <select aria-label={placeholder.replace(/—/g, "").trim()} value={options.includes(value ?? -1) ? value! : ""} disabled={disabled} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">{placeholder}</option>
      {options.map((s) => (
        <option key={s} value={s}>
          {nm(s)}
        </option>
      ))}
    </select>
  );
}

function HunterCard({ seatNums, nm, onShoot, onSkip }: { seatNums: number[]; nm: Nm; onShoot: (s: number) => void; onSkip: () => void }) {
  const [t, setT] = useState<number | null>(null);
  return (
    <div className="card stack" style={{ borderColor: "var(--moon-dim)" }}>
      <h3>🏹 Thợ săn vừa chết — mời bắn 1 người</h3>
      <SeatSelect value={t} onChange={setT} options={seatNums} nm={nm} />
      <div className="row">
        <button className="btn danger grow" disabled={t == null || !seatNums.includes(t)} onClick={() => t != null && seatNums.includes(t) && onShoot(t)}>
          Bắn
        </button>
        <button className="btn grow" onClick={onSkip}>
          Không bắn
        </button>
      </div>
    </div>
  );
}

const Verdict = ({ yes, text }: { yes: boolean; text: string }) => (
  <div className={yes ? "error" : "ok"} style={{ marginTop: 6 }}>
    {text}
  </div>
);

/* ------------------------------------------------------------------ */
function NightControl({ roles, seatNums, game, update, nm, withWinner, logDeaths }: Ctx) {
  const alive = seatNums.filter((s) => isAlive(game, s));
  const dead = seatNums.filter((s) => !isAlive(game, s));
  const n = game.phase.n;
  const t = game.tonight;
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
      summary.push(`🐺 Sói cắn ${nm(tt.wolf)}${g.cubRage ? ` + ${nm(tt.wolf2)}` : ""}${tt.curse ? " (nguyền)" : ""}`);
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

  const guardBad = t.guard != null && t.guard === game.guardLast;

  return (
    <div className="card">
      <div className="row between">
        <h1 className="phase"><Moon aria-hidden="true" /> {phaseLabel(game.phase)}</h1>
        <span className="tag">{alive.length} người sống</span>
      </div>
      <p className="call muted" style={{ fontStyle: "italic" }}>
        “Trời tối rồi, cả làng hãy nhắm mắt lại…”
      </p>
      {steps.map((step) => {
        const hs = holders(step);
        const anyAlive = hs.some((s) => isAlive(game, s));
        const apprentice = step.id === "seer" && hs.some((s) => roles[String(s)] === "apprentice");
        const lead = ROLES[apprentice ? "apprentice" : step.roles[0]];
        const isSeer = (s: number) => NIGHT_STEPS.some((candidate) => candidate.id === "seer" && nightHolders(game, roles, candidate).includes(s));
        const pk = t.picks[step.id] ?? [];
        const pack = step.id === "wolf" || step.id === "wolfmeet";
        return (
          <div key={step.id} className={`step ${anyAlive ? "" : "skip"}`}>
            <div className="row between">
              <b>
                {pack ? "🐺 Bầy Sói" : `${lead.icon} ${lead.name}`}
                {step.id === "wolfmeet" ? " — nhận mặt" : ""}
              </b>
              <span className="small muted">{hs.map((s) => nm(s)).join(", ")}</span>
            </div>
            {!anyAlive && <div className="small warn" style={{ margin: "6px 0" }}>Đã chết — vẫn gọi giả vài giây để giữ bí mật.</div>}
            <p className="call">“{apprentice ? step.call.replaceAll("Tiên tri", "Tiên tri tập sự") : step.call}”</p>
            {step.reminder && <div className="rem">⚠️ {step.reminder}</div>}

            {anyAlive && step.action === "cupid" && <CupidControl game={game} alive={alive} nm={nm} update={update} />}

            {anyAlive && step.action === "guard" && (
              <>
                <SeatSelect value={t.guard} onChange={(v) => setT({ guard: v })} options={alive} nm={nm} placeholder="— bảo vệ ai —" />
                {guardBad && <div className="error" style={{ marginTop: 6 }}>Sai luật: đêm trước đã bảo vệ {nm(t.guard)}. Mời Bảo vệ chọn người khác.</div>}
                {game.guardLast != null && <div className="small muted" style={{ marginTop: 4 }}>Đêm trước: {nm(game.guardLast)}</div>}
              </>
            )}

            {anyAlive && step.action === "wolfKill" && (
              <div className="stack">
                {aliveRole("littlegirl") && <div className="rem">👧 Có Cô bé đang hé mắt — để ý xem Sói có bắt được không (vai tự xử lý).</div>}
                <SeatSelect value={t.wolf} onChange={(v) => setT({ wolf: v, wolf2: t.wolf2 === v || v == null ? null : t.wolf2, save: false, curse: false })} options={alive} nm={nm} placeholder="— Sói cắn ai —" />
                {game.cubRage && (
                  <SeatSelect value={t.wolf2} onChange={(v) => setT({ wolf2: v })} options={alive.filter((s) => s !== t.wolf)} nm={nm} placeholder="— nạn nhân thứ 2 (Sói con) —" disabled={t.wolf == null} />
                )}
                {aliveRole("alphawolf") && !game.alphaUsed && (
                  <label className="row">
                    <input type="checkbox" checked={t.curse} disabled={t.wolf == null || isWolfSeat(game, roles, t.wolf)} onChange={(e) => setT({ curse: e.target.checked })} style={{ width: 22, height: 22 }} />
                    <span>🌑 Sói nguyền dùng lời nguyền (nạn nhân hoá Sói thay vì chết)</span>
                  </label>
                )}
              </div>
            )}

            {anyAlive && step.action === "seer" && (
              <>
                <SeatSelect value={pk[0]} onChange={(v) => setPick(step.id, 0, v)} options={alive} nm={nm} placeholder="— soi ai —" />
                {pk[0] != null && (
                  <Verdict yes={seerSeesWolf(game, roles, pk[0])} text={`${nm(pk[0])}: ${seerSeesWolf(game, roles, pk[0]) ? "👍 LÀ SÓI" : "👎 Không phải Sói"}`} />
                )}
              </>
            )}

            {anyAlive && step.action === "isSeer" && (
              <>
                <SeatSelect value={pk[0]} onChange={(v) => setPick(step.id, 0, v)} options={alive} nm={nm} placeholder="— xem ai —" />
                {pk[0] != null && (
                  <Verdict yes={isSeer(pk[0])} text={`${nm(pk[0])}: ${isSeer(pk[0]) ? "👍 LÀ Tiên tri" : "👎 Không phải Tiên tri"}`} />
                )}
              </>
            )}

            {anyAlive && step.action === "fox" &&
              (game.foxLost ? (
                <div className="small muted">Cáo đã mất năng lực — gọi giả.</div>
              ) : (
                <>
                  <SeatSelect value={pk[0]} onChange={(v) => setPick(step.id, 0, v)} options={alive} nm={nm} placeholder="— đánh hơi ai —" />
                  {pk[0] != null && (
                    <Verdict
                      yes={foxSmells(game, roles, pk[0])}
                      text={`${[pk[0], ...aliveNeighbors(game, roles, pk[0])].map((s) => nm(s)).join(", ")}: ${foxSmells(game, roles, pk[0]) ? "👍 CÓ Sói" : "👎 Không có Sói (Cáo mất năng lực)"}`}
                    />
                  )}
                </>
              ))}

            {anyAlive && step.action === "medium" &&
              (dead.length ? (
                <>
                  <SeatSelect value={pk[0]} onChange={(v) => setPick(step.id, 0, v)} options={dead} nm={nm} placeholder="— hỏi linh hồn nào —" />
                  {pk[0] != null && (
                    <Verdict yes={isWolfSeat(game, roles, pk[0])} text={`${nm(pk[0])}: ${isWolfSeat(game, roles, pk[0]) ? "👍 LÀ SÓI" : "👎 Không phải Sói"}`} />
                  )}
                </>
              ) : (
                <div className="small muted">Chưa có ai chết — gọi giả.</div>
              ))}

            {anyAlive && step.action === "witch" && (
              <div className="stack">
                <div className="small">
                  Người bị cắn đêm nay: <b>{t.wolf != null ? nm(t.wolf) : "chưa chọn"}</b>
                </div>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={t.save}
                    disabled={game.witchSaveUsed || t.wolf == null}
                    onChange={(e) => setT({ save: e.target.checked })}
                    style={{ width: 22, height: 22 }}
                  />
                  <span>💚 Dùng bình cứu {game.witchSaveUsed && <span className="tag">đã dùng</span>}</span>
                </label>
                <SeatSelect
                  value={t.poison}
                  onChange={(v) => setT({ poison: v })}
                  options={alive}
                  nm={nm}
                  placeholder={game.witchPoisonUsed ? "Bình độc đã dùng" : "— không dùng bình độc —"}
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
                placeholder="— không giết ai —"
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
                    placeholder={`— người bị bùa thứ ${idx + 1} —`}
                    disabled={idx === 1 && pk[0] == null}
                  />
                ))}
                {game.charmed.length > 0 && <div className="small muted">Đã bị bùa: {game.charmed.map((s) => nm(s)).join(", ")}</div>}
              </div>
            )}
          </div>
        );
      })}
      <button className="btn primary block" disabled={guardBad} onClick={resolve}>
        Tính kết quả đêm
      </button>
    </div>
  );
}

function CupidControl({ game, alive, nm, update }: { game: Game; alive: number[]; nm: Nm; update: Update }) {
  const [a, setA] = useState<number | null>(game.lovers?.[0] ?? null);
  const [b, setB] = useState<number | null>(game.lovers?.[1] ?? null);
  if (game.lovers) return <div className="ok">💘 Đã ghép: {nm(game.lovers[0])} ❤ {nm(game.lovers[1])}</div>;
  return (
    <div className="stack">
      <SeatSelect value={a} onChange={(s) => { setA(s); if (s === b) setB(null); }} options={alive} nm={nm} placeholder="— người thứ nhất —" />
      <SeatSelect value={b} onChange={setB} options={alive.filter((s) => s !== a)} nm={nm} placeholder="— người thứ hai —" />
      <button
        className="btn sm"
        disabled={a == null || b == null || a === b}
        onClick={() => {
          if (a == null || b == null || a === b) return;
          update((g) => g.lovers || !isAlive(g, a) || !isAlive(g, b) ? g
            : addLog({ ...g, lovers: [a, b] }, `💘 Cupid ghép đôi ${nm(a)} ❤ ${nm(b)}`));
        }}
      >
        Ghép đôi
      </button>
    </div>
  );
}

function DayControl({ roles, seatNums, game, update, nm, withWinner, logDeaths }: Ctx) {
  const alive = seatNums.filter((s) => isAlive(game, s));
  const [vote, setVote] = useState<number | null>(null);
  const voted = game.dayVoteDone;
  const noVote = game.revealed.filter((s) => hasRolePower(game, roles, s, "idiot") && isAlive(game, s));
  const has = (id: RoleId) => alive.some((s) => hasRolePower(game, roles, s, id));

  return (
    <div className="card stack">
      <div className="row between">
        <h1 className="phase"><Sun aria-hidden="true" /> {phaseLabel(game.phase)}</h1>
        <span className="tag">{alive.length} người sống</span>
      </div>
      <p className="call" style={{ fontStyle: "italic" }}>“Trời sáng rồi, cả làng hãy thức dậy.”</p>
      {game.announce && <div className="warn" style={{ fontSize: "1.05rem" }}>📢 {game.announce}</div>}
      <p className="small muted" style={{ margin: 0 }}>
        Mời mọi người thảo luận, đề cử rồi bỏ phiếu. Người chết không được nói.
      </p>
      {noVote.length > 0 && <div className="rem">🤪 Không được bỏ phiếu: {noVote.map((s) => nm(s)).join(", ")}</div>}
      {has("mayor") && <div className="rem">🎖️ Có Trưởng làng: phiếu của Trưởng làng tính x2.</div>}
      {has("scapegoat") && <div className="rem">🐐 Hoà phiếu → chọn Kẻ thế mạng ở ô bên dưới.</div>}
      <h3>Kết quả bỏ phiếu</h3>
      {voted && <p className="ok" role="status">Đã chốt kết quả bỏ phiếu.</p>}
      <SeatSelect value={vote} onChange={setVote} options={alive} nm={nm} placeholder="— người bị treo cổ —" disabled={voted} />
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
        >
          Treo cổ
        </button>
        <button
          className="btn grow"
          disabled={voted}
          onClick={() => {
            update((g) => g.dayVoteDone || g.pendingHunter || g.winner ? g : addLog({ ...g, dayVoteDone: true }, "🗳️ Không ai bị treo cổ"));
          }}
        >
          Không treo ai
        </button>
      </div>
      <button className="btn primary block" disabled={!voted || game.pendingHunter} onClick={() => update((g) => startNight(g))}>
        Sang đêm {game.phase.n + 1}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
function LogTab({ game, update }: { game: Game; update: Update }) {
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
        <label htmlFor="game-note">Ghi chú ván</label>
        <textarea id="game-note" value={text} placeholder={`Ghi chú ${phaseLabel(game.phase)}… (ai nói gì, ai nghi ai)`} onChange={(e) => setText(e.target.value)} />
        <button className="btn block" onClick={add} disabled={!text.trim()}>
          Thêm ghi chú
        </button>
      </div>
      <div className="card">
        {entries.length === 0 && <p className="muted">Chưa có sự kiện nào.</p>}
        <ul className="log">
          {entries.map((e) => (
            <li key={e.id} className={e.kind ?? ""}>
              <span className="ph">{e.phase}</span>
              <span className="tx">{e.text}</span>
              {e.kind === "note" && (
                <button
                  className="x"
                  aria-label="Xoá ghi chú"
                  onClick={() => confirm("Xoá ghi chú này?") && update((g) => ({ ...g, log: g.log.filter((x) => x.id !== e.id) }))}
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
  return (
    <>
      {GENERAL_RULES.map((sec) => (
        <div className="card" key={sec.title}>
          <h3>{sec.title}</h3>
          <ul className="rules">
            {sec.items.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      ))}
      {(["village", "wolf", "solo"] as Team[]).map((team) => (
        <div className="card" key={team}>
          <h3>{TEAM_LABEL[team]}</h3>
          {ROLE_ORDER.filter((id) => ROLES[id].team === team)
            .sort((a, b) => Number(present.has(b)) - Number(present.has(a)))
            .map((id) => {
              const r = ROLES[id];
              return (
                <details key={id} open={present.has(id)}>
                  <summary>
                    {r.icon} {r.name} {present.has(id) && <span className="tag gold">trong ván</span>}
                    {!r.auto && <span className="tag">tự xử lý</span>}
                  </summary>
                  <p className="small">{r.short}</p>
                  <ul className="rules small">
                    {r.rules.map((x) => (
                      <li key={x}>{x}</li>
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
