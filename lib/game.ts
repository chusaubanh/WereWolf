// Logic ván chơi thuần (không I/O) — chạy trên máy quản trò.
import { isUltimateRole, NIGHT_STEPS, ROLES, type GameFaction, type NightStep, type RoleId } from "./roles.ts";
import type { StoryFact } from "./recap.ts";
import { doubleFaceAbilities, doubleFaceFaction, type DoubleFaceHands, type DoubleFaceRuleset } from "./double-face.ts";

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
  ghostClue?: string;
}

export interface GameState {
  phase: Phase;
  dead: Record<string, string>; // seat -> nguyên nhân
  lovers: [number, number] | null;
  cupidFaction?: true;
  cupidBondBroken?: true;
  ultimate?: UltimateState;
  doubleFace?: {
    ruleset: DoubleFaceRuleset;
    hands: DoubleFaceHands;
    restrictedVote?: { day: number; seats: number[] };
  };
  pendingHunterSeats?: number[];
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

export interface UltimateState {
  used?: string[];
  roles?: Record<number, RoleId>;
  copy?: { seat: number; target: number };
  reserve?: RoleId;
  blessing?: number;
  cult?: number[];
  hoodlum?: { seat: number; targets: number[] };
  delayedBites?: Record<number, number>;
  noWolfBiteNight?: number;
  dreamAwake?: boolean;
  banished?: number;
  silenced?: number;
  vampireTarget?: number;
  secondVote?: boolean;
  firstVotePublished?: boolean;
  ghostClue?: string;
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
export const isWolfSeat = (g: GameState, roles: Roles, s: number) => {
  const hand = g.doubleFace?.hands[s];
  if (hand) return doubleFaceFaction(hand) === "wolf";
  const role = effectiveRole(g, roles, s);
  return role !== null && ROLES[role].isWolf;
};
export function hasRolePower(g: GameState, roles: Roles, s: number, id: RoleId) {
  const hand = g.doubleFace?.hands[s];
  if (!hand) return effectiveRole(g, roles, s) === id;
  if (id === "wolf") return doubleFaceFaction(hand) === "wolf";
  if (id === "cupid" && g.cupidBondBroken) return false;
  return doubleFaceAbilities(hand).includes(id);
}

export const CUPID_WIN = "💘 Phe thứ ba (Cupid và cặp đôi) thắng!";
export const VAMPIRE_WIN = "🦇 Phe Ma cà rồng thắng!";
export const LONE_WOLF_WIN = "🐺 Sói cô đơn thắng!";
export const CULT_WIN = "🔔 Trưởng giáo phái thắng!";

export function activeCupidFaction(g: GameState, roles: Roles): number[] {
  if (!g.cupidFaction || g.cupidBondBroken || !g.lovers?.every((seat) => isAlive(g, seat))) return [];
  const cupid = Object.keys(roles).find((seat) => (g.doubleFace?.hands[seat] ?? [roles[seat]]).includes("cupid"));
  return cupid === undefined ? [] : [...new Set([...g.lovers, Number(cupid)])];
}

export function effectiveRole(g: GameState | null, roles: Roles, seat: number): RoleId | null {
  const role = roles[String(seat)];
  if (!role) return null;
  if (g?.converted?.includes(seat)) return "wolf";
  if (g?.cupidFaction && g.cupidBondBroken && role === "cupid") return "villager";
  return g?.ultimate?.roles?.[seat] ?? (role === "drunk" ? "villager" : role);
}

export function gameFaction(g: GameState, roles: Roles, seat: number): GameFaction {
  if (activeCupidFaction(g, roles).includes(seat)) return "cupid";
  if (g.cupidFaction && g.cupidBondBroken && g.lovers?.includes(seat) && !isAlive(g, seat)) return "cupid";
  const hand = g.doubleFace?.hands[seat];
  if (hand) return doubleFaceFaction(hand);
  const role = effectiveRole(g, roles, seat)!;
  // Rooms predating the Cupid faction used village alignment for Cupid.
  if (!g.cupidFaction && role === "cupid") return "village";
  return role === "vampire" ? "vampire" : ROLES[role].team;
}

export function setLovers(g: GameState, lovers: GameState["lovers"]): GameState {
  const next = { ...g, lovers };
  if (!lovers?.every((seat) => g.lovers?.includes(seat))) delete next.cupidBondBroken;
  return next;
}

export function wolfChiefSeat(g: GameState, roles: Roles): number | undefined {
  return Object.keys(roles).map(Number).find(seat => isAlive(g, seat) && hasRolePower(g, roles, seat, "wolfchief"));
}

export const wolfBiteBlocked = (g: GameState) => g.ultimate?.noWolfBiteNight === g.phase.n;
export const canSecondWolfBite = (g: GameState, roles: Roles) => g.cubRage && !wolfBiteBlocked(g) && wolfChiefSeat(g, roles) == null;
export const isBanished = (g: GameState, seat: number) => g.phase.kind === "day" && g.ultimate?.banished === seat;

export function nightHolders(g: GameState, roles: Roles, step: NightStep): number[] {
  const seats = Object.keys(roles).map(Number);
  if (step.id === "wolf" || step.id === "wolfmeet") return seats.filter((s) => isWolfSeat(g, roles, s)
    && (!hasRolePower(g, roles, s, "dreamwolf") || g.ultimate?.dreamAwake));
  const original = seats.filter((s) => step.roles.some((id) => hasRolePower(g, roles, s, id)));
  if (step.id === "seer" && original.length > 0 && original.every((s) => !isAlive(g, s))) {
    const apprentices = seats.filter((s) => hasRolePower(g, roles, s, "apprentice") && isAlive(g, s));
    if (apprentices.length) return apprentices;
  }
  return original;
}

export const seerSeesWolf = (g: GameState, roles: Roles, s: number) => {
  if (g.doubleFace) return isWolfSeat(g, roles, s);
  const role = effectiveRole(g, roles, s);
  return role !== null && ROLES[role].seerSees === "wolf";
};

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
    if (state.phase.kind === "night" && state.ultimate?.blessing === s && c !== "Chết theo người yêu" && !c.startsWith("Điều chỉnh:")) {
      state.ultimate = { ...state.ultimate, blessing: undefined };
      return;
    }
    const id = effectiveRole(state, roles, s);
    state.dead[String(s)] = c;
    died.push(s);
    if (hasRolePower(state, roles, s, "hunter")) {
      state.pendingHunter = true;
      state.pendingHunterSeats = [...(state.pendingHunterSeats ?? []), s];
    }
    if (id === "wolfcub") state.cubRage = true;
    if (id === "diseased" && c === "Bị Sói cắn") {
      state.ultimate = { ...state.ultimate, noWolfBiteNight: state.phase.n + 1 };
    }
    if (id && id !== "dreamwolf" && ROLES[id].isWolf && Object.values(roles).includes("dreamwolf")) {
      state.ultimate = { ...state.ultimate, dreamAwake: true };
    }
    const copy = state.ultimate?.copy;
    if (id && copy?.target === s && isAlive(state, copy.seat) && !state.converted.includes(copy.seat)) {
      state.ultimate = { ...state.ultimate, copy: undefined, roles: { ...state.ultimate?.roles, [copy.seat]: id } };
    }
    if (state.lovers && state.lovers.includes(s)) {
      if (state.cupidFaction && !state.cupidBondBroken) {
        state.cupidBondBroken = true;
        state.converted = state.converted.filter((seat) => roles[String(seat)] !== "cupid");
      }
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
    && (!step.afterFirstNight || g.phase.n > 1) && (!step.oncePerGame || !g.ultimate?.used?.includes(step.id))
    && nightHolders(g, roles, step).some(alive);
  const activeSteps = NIGHT_STEPS.filter(active);
  const acts = (id: string) => activeSteps.some((step) => step.id === id);
  const wolf = !wolfBiteBlocked(g) && acts("wolf") && alive(t.wolf) ? t.wolf : null;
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
    if (targets.length) picks[step.id] = [...new Set(targets)].slice(0, step.id === "piper" || step.id === "hoodlum" ? 2 : 1);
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
    ...(t.ghostClue && { ghostClue: t.ghostClue }),
  };
}

/** Tính kết quả đêm. notes = sự kiện bí mật cho quản trò (hoá Sói, Già làng…). */
type NightEffect = Extract<StoryFact, { kind: "nightOutcome" | "specialOutcome" }> | { kind: "resolvedDeath"; seat: number; cause: string };

export function resolveNight(g: GameState, roles: Roles): { g: GameState; died: number[]; notes: string[]; outcomes: NightEffect[] } {
  if (g.phase.kind !== "night" || g.pendingHunter || g.winner) return { g, died: [], notes: [], outcomes: [] };
  const t = validTonight(g, roles);
  const save = t.save;
  let state: GameState = { ...g, cubRage: false, converted: [...g.converted] };
  if (Object.values(roles).some(isUltimateRole)) {
    const actor = (id: RoleId) => Object.keys(roles).map(Number).find((seat) => hasRolePower(g, roles, seat, id))!;
    const u = g.ultimate;
    const picks = t.picks;
    state.ultimate = {
      ...u,
      banished: picks.oldhag?.[0],
      silenced: picks.spellcaster?.[0],
      ghostClue: t.ghostClue,
      vampireTarget: picks.vampire?.[0],
      secondVote: Boolean(picks.troublemaker?.length),
      firstVotePublished: false,
      blessing: picks.priest?.[0] ?? u?.blessing,
      used: [...new Set([...(u?.used ?? []), ...["pi", "priest", "troublemaker"].filter((key) => picks[key]?.length)])],
      cult: [...new Set([...(u?.cult ?? []), ...(picks.cultleader ?? [])])],
      copy: picks.doppelganger?.length ? { seat: actor("doppelganger"), target: picks.doppelganger[0] } : u?.copy,
      hoodlum: picks.hoodlum?.length === 2 ? { seat: actor("hoodlum"), targets: picks.hoodlum } : u?.hoodlum,
    };
  }
  const died: number[] = [];
  const notes: string[] = [];
  const outcomes: NightEffect[] = [];
  const doKill = (s: number, cause: string) => {
    const blessed = state.ultimate?.blessing === s;
    const r = kill(state, roles, s, cause);
    state = r.g;
    if (blessed && state.ultimate?.blessing === undefined && !r.died.length) {
      notes.push("Lời ban phước đã chặn một lần tử vong.");
      outcomes.push({ kind: "specialOutcome", outcome: "blessed", seat: s });
    }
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
    const id = effectiveRole(state, roles, v);
    if (id === "vampire") return;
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
    if (id === "toughguy" && state.ultimate?.delayedBites?.[v] === undefined && state.ultimate?.blessing !== v) {
      state.ultimate = { ...state.ultimate, delayedBites: { ...state.ultimate?.delayedBites, [v]: g.phase.n + 1 } };
      outcomes.push({ kind: "specialOutcome", outcome: "biteDeferred", seat: v });
      return;
    }
    doKill(v, "Bị Sói cắn");
  });
  if (t.poison != null) doKill(t.poison, "Bị Phù thủy đầu độc");
  const sk = t.picks.serialkiller?.[0];
  if (sk != null) doKill(sk, "Bị Sát nhân giết");
  const ww = t.picks.whitewolf?.[0];
  if (ww != null) doKill(ww, "Bị Sói trắng giết");
  for (const [seat, night] of Object.entries(state.ultimate?.delayedBites ?? {})) {
    if (night === g.phase.n) doKill(Number(seat), "Vết cắn phát tác");
  }
  const oldManNight = Object.values(roles).filter((id) => ROLES[id].isWolf).length + 1;
  if (g.phase.n === 1 || g.phase.n === oldManNight) {
    for (const seat of Object.keys(roles).map(Number)) {
      if (g.phase.n === 1 && hasRolePower(state, roles, seat, "ghost")) doKill(seat, "Hồn ma rời làng");
      if (g.phase.n === oldManNight && hasRolePower(state, roles, seat, "oldman")) doKill(seat, "Ông lão qua đời");
    }
  }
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
  if (!roles[String(s)] || !isAlive(g, s) || isBanished(g, s)) return { g, died: [] };
  const id = effectiveRole(g, roles, s);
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

export function startNight(g: GameState, roles?: Roles): GameState {
  if (g.phase.kind !== "day" || !g.dayVoteDone || g.pendingHunter || g.winner) return g;
  const next: GameState = { ...g, phase: { kind: "night", n: g.phase.n + 1 }, tonight: emptyTonight(), dayVoteDone: false, announce: undefined };
  if (roles && g.ultimate) {
    const u = g.ultimate;
    const drunk = u.reserve && next.phase.n === 3
      ? Object.keys(roles).map(Number).find((seat) => isAlive(g, seat) && roles[seat] === "drunk" && !g.converted.includes(seat))
      : undefined;
    const changes = { ...u.roles };
    if (drunk !== undefined && u.reserve) changes[drunk] = u.reserve;
    next.ultimate = { ...u, roles: changes, ghostClue: undefined };
  }
  return next;
}

/** Kiểm tra phe thắng. */
export function checkWinner(g: GameState, roles: Roles): string | null {
  if (g.pendingHunter) return null;
  const alive = Object.keys(roles).map(Number).filter((s) => isAlive(g, s));
  if (!alive.length) return "Hòa. Không còn ai sống.";
  const duskTarget = g.ultimate?.vampireTarget;
  if (g.phase.kind === "day" && duskTarget !== undefined && isAlive(g, duskTarget) && !isBanished(g, duskTarget)) return null;
  const cupidTeam = activeCupidFaction(g, roles);
  if (cupidTeam.length && alive.every((seat) => cupidTeam.includes(seat))) return CUPID_WIN;
  if (g.doubleFace) {
    const factions = new Set(alive.map((seat) => gameFaction(g, roles, seat)));
    return factions.size > 1 ? null : factions.has("wolf") ? "🐺 Phe Ma Sói thắng!" : "🧑‍🌾 Phe Dân làng thắng!";
  }
  const has = (id: RoleId) => alive.some((s) => !cupidTeam.includes(s) && hasRolePower(g, roles, s, id));
  if (!g.cupidFaction && g.lovers) {
    const [a, b] = g.lovers;
    const team = (s: number) => g.converted.includes(s) ? "wolf" : roles[s] === "cupid" ? "village" : roleAt(roles, s)?.team;
    const cross = team(a) !== team(b) || (team(a) === "solo" && roles[String(a)] !== roles[String(b)]);
    if (cross && alive.length === 2 && isAlive(g, a) && isAlive(g, b)) return "💘 Cặp đôi thắng!";
  }
  const piper = alive.find((s) => !cupidTeam.includes(s) && hasRolePower(g, roles, s, "piper"));
  if (piper != null && alive.every((s) => s === piper || g.charmed.includes(s))) return "🎶 Người thổi sáo thắng!";
  const cult = alive.find((s) => !cupidTeam.includes(s) && hasRolePower(g, roles, s, "cultleader"));
  if (cult != null && alive.every((s) => s === cult || g.ultimate?.cult?.includes(s))) return CULT_WIN;
  if (alive.length === 1 && has("whitewolf")) return "🤍 Sói trắng thắng!";
  if (alive.length === 1 && has("lonewolf")) return LONE_WOLF_WIN;
  const skAlive = has("serialkiller");
  const vampires = alive.filter((seat) => !cupidTeam.includes(seat) && hasRolePower(g, roles, seat, "vampire"));
  if (vampires.length === alive.length) return VAMPIRE_WIN;
  if (skAlive && alive.length <= 2 && !vampires.length) return "🔪 Sát nhân thắng!";
  if (cupidTeam.length) return null;
  if (vampires.length) return null;
  const wolfSeats = alive.filter((s) => isWolfSeat(g, roles, s));
  const pack = wolfSeats.filter((s) => gameFaction(g, roles, s) === "wolf").length;
  const others = alive.length - wolfSeats.length;
  if (wolfSeats.length === 0 && !skAlive) return "🧑‍🌾 Phe Dân làng thắng!";
  if (pack > 0 && wolfSeats.length >= others && !skAlive) return "🐺 Phe Ma Sói thắng!";
  return null;
}
