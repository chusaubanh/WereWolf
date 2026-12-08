// Logic ván chơi thuần (không I/O) — chạy trên máy quản trò.
import { NIGHT_STEPS, ROLES, type NightStep, type RoleId } from "./roles.ts";
import type { StoryFact } from "./recap.ts";

export type Phase = { kind: "night" | "day"; n: number };

export interface LogEntry {
  id: string;
  phase: string; // "Đêm 1", "Ngày 1"
  text: string;
  kind?: "death" | "info" | "note" | "win";
  ts: number;
}

export interface Tonight {
  guard: number | null;
  wolf: number | null;
  wolf2: number | null; // khi Sói con vừa chết
  save: boolean;
  poison: number | null;
  curse: boolean; // Sói nguyền dùng lời nguyền lên nạn nhân
  picks: Record<string, number[]>; // các bước khác theo id bước
}

export interface GameState {
  phase: Phase;
  dead: Record<string, string>; // seat -> nguyên nhân
  lovers: [number, number] | null;
  witchSaveUsed: boolean;
  witchPoisonUsed: boolean;
  guardLast: number | null;
  elderHit: boolean;
  converted: number[]; // đã hoá Sói
  alphaUsed: boolean;
  cubRage: boolean; // đêm tới Sói cắn 2
  revealed: number[]; // Kẻ khờ / Hoàng tử đã lật bài
  charmed: number[];
  foxLost: boolean;
  tonight: Tonight;
  notes: Record<string, string>;
  log: LogEntry[];
  pendingHunter: boolean;
  dayVoteDone: boolean;
  winner: string | null;
  manualDeferredWinner?: string;
  announce?: string;
}

export const emptyTonight = (): Tonight => ({ guard: null, wolf: null, wolf2: null, save: false, poison: null, curse: false, picks: {} });

export function newGame(): GameState {
  return {
    phase: { kind: "night", n: 1 },
    dead: {},
    lovers: null,
    witchSaveUsed: false,
    witchPoisonUsed: false,
    guardLast: null,
    elderHit: false,
    converted: [],
    alphaUsed: false,
    cubRage: false,
    revealed: [],
    charmed: [],
    foxLost: false,
    tonight: emptyTonight(),
    notes: {},
    log: [],
    pendingHunter: false,
    dayVoteDone: false,
    winner: null,
  };
}

/** Bổ sung trường còn thiếu cho state lưu từ phiên bản cũ. */
export function normalize(g: Partial<GameState>): GameState {
  const base = newGame();
  const dayVoteDone = g.dayVoteDone ?? (g.phase?.kind === "day" && (g.log ?? []).some(
    (entry) => entry.phase === phaseLabel(g.phase!) && entry.text.startsWith("🗳️"),
  ));
  return { ...base, ...g, dayVoteDone, tonight: { ...base.tonight, ...(g.tonight ?? {}), picks: { ...(g.tonight?.picks ?? {}) } } };
}

export const phaseLabel = (p: Phase) => `${p.kind === "night" ? "Đêm" : "Ngày"} ${p.n}`;

export type Roles = Record<string, RoleId>; // seat -> vai

export const isAlive = (g: GameState, seat: number) => !(String(seat) in g.dead);
export const roleAt = (roles: Roles, s: number) => ROLES[roles[String(s)]];
export const isWolfSeat = (g: GameState, roles: Roles, s: number) => roleAt(roles, s)?.isWolf || g.converted.includes(s);
export const hasRolePower = (g: GameState, roles: Roles, s: number, id: RoleId) =>
  roles[String(s)] === id && !g.converted.includes(s);

export function wolfChiefSeat(g: GameState, roles: Roles): number | undefined {
  return Object.keys(roles).map(Number).find(seat => isAlive(g, seat) && hasRolePower(g, roles, seat, "wolfchief"));
}

export const canSecondWolfBite = (g: GameState, roles: Roles) => g.cubRage && wolfChiefSeat(g, roles) == null;

export function nightHolders(g: GameState, roles: Roles, step: NightStep): number[] {
  const seats = Object.keys(roles).map(Number);
  if (step.id === "wolf" || step.id === "wolfmeet") return seats.filter((s) => isWolfSeat(g, roles, s));
  const original = seats.filter((s) => step.roles.some((id) => hasRolePower(g, roles, s, id)));
  if (step.id === "seer" && original.length > 0 && original.every((s) => !isAlive(g, s))) {
    const apprentices = seats.filter((s) => hasRolePower(g, roles, s, "apprentice") && isAlive(g, s));
    if (apprentices.length) return apprentices;
  }
  return original;
}

export const seerSeesWolf = (g: GameState, roles: Roles, s: number) =>
  g.converted.includes(s) || roleAt(roles, s)?.seerSees === "wolf";

/** Người còn sống gần nhất bên trái và bên phải. */
export function aliveNeighbors(g: GameState, roles: Roles, s: number): number[] {
  const order = Object.keys(roles).map(Number).sort((a, b) => a - b);
  const i = order.indexOf(s);
  if (i < 0) return [];
  const res: number[] = [];
  for (const dir of [-1, 1]) {
    for (let k = 1; k < order.length; k++) {
      const c = order[(i + dir * k + order.length * k) % order.length];
      if (c !== s && isAlive(g, c)) {
        if (!res.includes(c)) res.push(c);
        break;
      }
    }
  }
  return res;
}

export const foxSmells = (g: GameState, roles: Roles, s: number) =>
  [s, ...aliveNeighbors(g, roles, s)].some((x) => isWolfSeat(g, roles, x));

let counter = 0;
export function addLog(g: GameState, text: string, kind: LogEntry["kind"] = "info"): GameState {
  counter++;
  const entry: LogEntry = { id: `${Date.now()}-${counter}`, phase: phaseLabel(g.phase), text, kind, ts: Date.now() };
  return { ...g, log: [...g.log, entry] };
}

/** Giết 1 người + kéo theo người yêu. */
export function kill(g: GameState, roles: Roles, seat: number, cause: string): { g: GameState; died: number[] } {
  const died: number[] = [];
  const state: GameState = { ...g, dead: { ...g.dead } };
  const doKill = (s: number, c: string) => {
    if (!roles[String(s)] || !isAlive(state, s)) return;
    state.dead[String(s)] = c;
    died.push(s);
    const id = roles[String(s)];
    if (id === "hunter" && !state.converted.includes(s)) state.pendingHunter = true;
    if (id === "wolfcub") state.cubRage = true;
    if (state.lovers && state.lovers.includes(s)) {
      const other = state.lovers[0] === s ? state.lovers[1] : state.lovers[0];
      doKill(other, "Chết theo người yêu");
    }
  };
  doKill(seat, cause);
  return { g: state, died };
}

export function validTonight(g: GameState, roles: Roles): Tonight {
  const t = g.tonight;
  const alive = (s: number | null | undefined): s is number =>
    s != null && Boolean(roles[String(s)]) && isAlive(g, s);
  const active = (step: NightStep) =>
    (!step.firstNightOnly || g.phase.n === 1) && (!step.evenNightsOnly || g.phase.n % 2 === 0)
    && nightHolders(g, roles, step).some(alive);
  const activeSteps = NIGHT_STEPS.filter(active);
  const acts = (id: string) => activeSteps.some((step) => step.id === id);
  const wolf = acts("wolf") && alive(t.wolf) ? t.wolf : null;
  const witch = acts("witch");
  const picks: Tonight["picks"] = {};
  for (const step of activeSteps) {
    const targets = (t.picks[step.id] ?? []).filter((seat) => {
      if (step.id === "medium") return Boolean(roles[String(seat)]) && !isAlive(g, seat);
      if (!alive(seat)) return false;
      if (step.id === "fox") return !g.foxLost;
      if (step.id === "whitewolf") return isWolfSeat(g, roles, seat) && !hasRolePower(g, roles, seat, "whitewolf");
      if (step.id === "serialkiller") return !hasRolePower(g, roles, seat, "serialkiller");
      if (step.id === "piper") return !hasRolePower(g, roles, seat, "piper") && !g.charmed.includes(seat);
      return true;
    });
    if (targets.length) picks[step.id] = [...new Set(targets)].slice(0, step.id === "piper" ? 2 : 1);
  }
  return {
    guard: acts("guard") && alive(t.guard) && t.guard !== g.guardLast ? t.guard : null,
    wolf,
    wolf2: wolf != null && canSecondWolfBite(g, roles) && alive(t.wolf2) && t.wolf2 !== wolf ? t.wolf2 : null,
    save: witch && !g.witchSaveUsed && wolf != null && t.save,
    poison: witch && !g.witchPoisonUsed && alive(t.poison) ? t.poison : null,
    curse: wolf != null && !g.alphaUsed && !isWolfSeat(g, roles, wolf) && t.curse
      && Object.keys(roles).map(Number).some((s) => alive(s) && hasRolePower(g, roles, s, "alphawolf")),
    picks,
  };
}

/** Tính kết quả đêm. notes = sự kiện bí mật cho quản trò (hoá Sói, Già làng…). */
type NightEffect = Extract<StoryFact, { kind: "nightOutcome" }> | { kind: "resolvedDeath"; seat: number; cause: string };

export function resolveNight(g: GameState, roles: Roles): { g: GameState; died: number[]; notes: string[]; outcomes: NightEffect[] } {
  if (g.phase.kind !== "night" || g.pendingHunter || g.winner) return { g, died: [], notes: [], outcomes: [] };
  const t = validTonight(g, roles);
  const save = t.save;
  let state: GameState = { ...g, cubRage: false, converted: [...g.converted] };
  const died: number[] = [];
  const notes: string[] = [];
  const outcomes: NightEffect[] = [];
  const doKill = (s: number, cause: string) => {
    const r = kill(state, roles, s, cause);
    state = r.g;
    died.push(...r.died);
    for (const seat of r.died) outcomes.push({ kind: "resolvedDeath", seat, cause: state.dead[String(seat)] });
  };

  const victims = [t.wolf, t.wolf2].filter((v): v is number => v != null);
  victims.forEach((v, idx) => {
    if (!isAlive(state, v)) return;
    if (t.guard === v) {
      outcomes.push({ kind: "nightOutcome", outcome: "guarded", seat: v });
      return notes.push(`Bảo vệ đã chặn Sói cắn ghế ${v}`);
    }
    if (idx === 0 && save) {
      outcomes.push({ kind: "nightOutcome", outcome: "saved", seat: v });
      return notes.push(`Phù thủy đã cứu ghế ${v}`);
    }
    const id = roles[String(v)];
    if (idx === 0 && t.curse && !state.alphaUsed) {
      state.alphaUsed = true;
      if (!state.converted.includes(v)) state.converted.push(v);
      outcomes.push({ kind: "nightOutcome", outcome: "converted", seat: v });
      return notes.push(`🌑 Ghế ${v} bị Sói nguyền — hoá thành Sói (chạm báo cho họ)`);
    }
    if (id === "cursed" && !state.converted.includes(v)) {
      state.converted.push(v);
      outcomes.push({ kind: "nightOutcome", outcome: "converted", seat: v });
      return notes.push(`🩸 Bán Sói ở ghế ${v} bị cắn và hoá Sói. Hãy báo riêng cho họ.`);
    }
    if (hasRolePower(state, roles, v, "elder") && !state.elderHit) {
      state.elderHit = true;
      outcomes.push({ kind: "nightOutcome", outcome: "elder", seat: v });
      return notes.push(`👴 Già làng ghế ${v} chịu được lần cắn đầu`);
    }
    doKill(v, "Bị Sói cắn");
  });
  if (t.poison != null) doKill(t.poison, "Bị Phù thủy đầu độc");
  const sk = t.picks.serialkiller?.[0];
  if (sk != null) doKill(sk, "Bị Sát nhân giết");
  const ww = t.picks.whitewolf?.[0];
  if (ww != null) doKill(ww, "Bị Sói trắng giết");
  const charm = t.picks.piper ?? [];
  if (charm.length) state.charmed = [...new Set([...state.charmed, ...charm])];
  const fox = t.picks.fox?.[0];
  if (fox != null && !foxSmells(g, roles, fox)) {
    state.foxLost = true;
    notes.push("🦊 Cáo đánh hơi trượt — mất năng lực");
  }

  state = {
    ...state,
    witchSaveUsed: state.witchSaveUsed || save,
    witchPoisonUsed: state.witchPoisonUsed || t.poison != null,
    guardLast: t.guard,
    phase: { kind: "day", n: g.phase.n },
  };
  return { g: state, died, notes, outcomes };
}

/** Treo cổ, có xét Kẻ khờ / Hoàng tử / Kẻ chán đời. */
export function hang(g: GameState, roles: Roles, s: number): { g: GameState; died: number[]; note?: string; winner?: string } {
  if (!roles[String(s)] || !isAlive(g, s)) return { g, died: [] };
  const id = g.converted.includes(s) ? "wolf" : roles[String(s)];
  if ((id === "idiot" || id === "prince") && !g.revealed.includes(s)) {
    return {
      g: { ...g, revealed: [...g.revealed, s] },
      died: [],
      note: id === "idiot" ? `🤪 Ghế ${s} là Kẻ khờ — lật bài, sống nhưng mất quyền bỏ phiếu` : `🤴 Ghế ${s} là Hoàng tử — lật bài, không bị treo`,
    };
  }
  const r = kill(g, roles, s, "Bị treo cổ");
  if (id === "tanner") return { ...r, winner: TANNER_WIN };
  return r;
}

export const TANNER_WIN = "🥀 Kẻ chán đời thắng (bị treo cổ)!";

export function startNight(g: GameState): GameState {
  if (g.phase.kind !== "day" || !g.dayVoteDone || g.pendingHunter || g.winner) return g;
  return { ...g, phase: { kind: "night", n: g.phase.n + 1 }, tonight: emptyTonight(), dayVoteDone: false, announce: undefined };
}

/** Kiểm tra phe thắng. */
export function checkWinner(g: GameState, roles: Roles): string | null {
  if (g.pendingHunter) return null;
  const alive = Object.keys(roles).map(Number).filter((s) => isAlive(g, s));
  if (!alive.length) return "Hòa. Không còn ai sống.";
  const has = (id: RoleId) => alive.some((s) => hasRolePower(g, roles, s, id));
  if (g.lovers) {
    const [a, b] = g.lovers;
    const team = (s: number) => g.converted.includes(s) ? "wolf" : roleAt(roles, s)?.team;
    const cross = team(a) !== team(b) || (team(a) === "solo" && roles[String(a)] !== roles[String(b)]);
    if (cross && alive.length === 2 && isAlive(g, a) && isAlive(g, b)) return "💘 Cặp đôi thắng!";
  }
  const piper = alive.find((s) => hasRolePower(g, roles, s, "piper"));
  if (piper != null && alive.every((s) => s === piper || g.charmed.includes(s))) return "🎶 Người thổi sáo thắng!";
  if (alive.length === 1 && has("whitewolf")) return "🤍 Sói trắng thắng!";
  const skAlive = has("serialkiller");
  if (skAlive && alive.length <= 2) return "🔪 Sát nhân thắng!";
  const wolfSeats = alive.filter((s) => isWolfSeat(g, roles, s));
  const pack = wolfSeats.filter((s) => g.converted.includes(s) || roleAt(roles, s).team !== "solo").length;
  const others = alive.length - wolfSeats.length;
  if (wolfSeats.length === 0 && !skAlive) return "🧑‍🌾 Phe Dân làng thắng!";
  if (pack > 0 && wolfSeats.length >= others && !skAlive) return "🐺 Phe Ma Sói thắng!";
  return null;
}
