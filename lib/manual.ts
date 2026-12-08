import {
  addLog,
  aliveNeighbors,
  canSecondWolfBite,
  checkWinner,
  emptyTonight,
  hang,
  hasRolePower,
  isAlive,
  isWolfSeat,
  kill,
  nightHolders,
  phaseLabel,
  resolveNight,
  startNight,
  validTonight,
  type GameState,
  type Phase,
  type Roles,
  type Tonight,
} from "./game.ts";
import { NIGHT_STEPS, ROLES, type NightStep, type RoleId } from "./roles.ts";
import { deathFact, type NightAction, type StoryFact } from "./recap.ts";

export type ManualStepStatus = "pending" | "recorded" | "skipped" | "unavailable";

export type PublicAnnouncement =
  | { kind: "night"; deadSeats: number[]; bearGrowl?: boolean }
  | { kind: "deaths"; deadSeats: number[] }
  | { kind: "win"; winner: string };

export interface PublicGameState {
  gameNo: number;
  publicRevision: number;
  phase: Phase;
  status: "playing" | "finished";
  deadSeats: number[];
  announcement: PublicAnnouncement | null;
  pendingHunter: boolean;
}

export interface ManualNightDraft {
  gameNo: number;
  night: number;
  revision: number;
  tonight: Tonight;
  lovers: [number, number] | null;
  stepStatus: Record<string, ManualStepStatus>;
  previewedRevision: number | null;
  notes: Record<string, string>;
}

export interface ManualNightPreview {
  gameNo: number;
  night: number;
  draftRevision: number;
  died: number[];
  causes: Record<string, string>;
  notes: string[];
  bearGrowl: boolean | null;
  converted: number[];
  pendingHunter: boolean;
  winner: string | null;
  incompleteSteps: string[];
  nextGame: GameState;
  announcement: PublicAnnouncement;
}

export interface ManualRecordInput {
  stepId: string;
  mode: "record" | "skip";
  target?: number | null;
  target2?: number | null;
  save?: boolean;
  poison?: number | null;
  curse?: boolean;
  note?: string;
}

export interface ManualOverrideInput {
  kind: "kill" | "revive" | "setLovers" | "note";
  seat?: number;
  lovers?: [number, number] | null;
  reason: string;
}

const formatSeat = (seat: number | null | undefined, names: Record<string, string>) =>
  seat == null ? "không chọn" : `${seat} (${names[String(seat)] ?? `Ghế ${seat}`})`;

function cloneGame(g: GameState): GameState {
  return {
    ...g,
    phase: { ...g.phase },
    dead: { ...g.dead },
    lovers: g.lovers ? [g.lovers[0], g.lovers[1]] : null,
    converted: [...g.converted],
    revealed: [...g.revealed],
    charmed: [...g.charmed],
    tonight: {
      ...g.tonight,
      picks: Object.fromEntries(Object.entries(g.tonight.picks).map(([k, v]) => [k, [...v]])),
    },
    notes: { ...g.notes },
    log: [...g.log],
  };
}

export function activeNightSteps(game: GameState, roles: Roles): NightStep[] {
  const n = game.phase.n;
  return NIGHT_STEPS.filter((step) => {
    if (step.firstNightOnly && n !== 1) return false;
    if (step.evenNightsOnly && n % 2 !== 0) return false;
    return nightHolders(game, roles, step).length > 0;
  });
}

export function isStepAvailable(game: GameState, roles: Roles, step: NightStep): boolean {
  const holders = nightHolders(game, roles, step);
  if (!holders.some((s) => isAlive(game, s))) return false;
  if (step.id === "fox" && game.foxLost) return false;
  if (step.id === "medium") {
    return Object.keys(roles).map(Number).some((s) => !isAlive(game, s));
  }
  if (step.id === "whitewolf") {
    return Object.keys(roles).map(Number).some((s) => isAlive(game, s) && isWolfSeat(game, roles, s) && !hasRolePower(game, roles, s, "whitewolf"));
  }
  if (step.id === "piper") {
    return Object.keys(roles).map(Number).some((s) => isAlive(game, s) && !hasRolePower(game, roles, s, "piper") && !game.charmed.includes(s));
  }
  return true;
}

export function initManualNightDraft(game: GameState, roles: Roles, gameNo: number): ManualNightDraft {
  const stepStatus: Record<string, ManualStepStatus> = {};
  for (const step of activeNightSteps(game, roles)) {
    if (!isStepAvailable(game, roles, step)) {
      stepStatus[step.id] = "unavailable";
    } else if (step.action === "none") {
      stepStatus[step.id] = "recorded";
    } else {
      stepStatus[step.id] = "pending";
    }
  }
  return {
    gameNo,
    night: game.phase.n,
    revision: 0,
    tonight: emptyTonight(),
    lovers: game.lovers ? [game.lovers[0], game.lovers[1]] : null,
    stepStatus,
    previewedRevision: null,
    notes: {},
  };
}

export function recordManualAction(
  game: GameState,
  roles: Roles,
  draft: ManualNightDraft,
  input: ManualRecordInput,
): { draft?: ManualNightDraft; error?: string } {
  if (game.phase.kind !== "night" || game.pendingHunter || game.winner) {
    return { error: "Không thể ghi nhận hành động ban đêm lúc này." };
  }
  if (draft.night !== game.phase.n) {
    return { error: "Bản nháp không khớp đêm hiện tại." };
  }
  const steps = activeNightSteps(game, roles);
  const step = steps.find((s) => s.id === input.stepId);
  if (!step) return { error: "Bước đêm không hợp lệ." };

  const available = isStepAvailable(game, roles, step);
  const nextTonight: Tonight = {
    ...draft.tonight,
    picks: Object.fromEntries(Object.entries(draft.tonight.picks).map(([k, v]) => [k, [...v]])),
  };
  let nextLovers = draft.lovers ? ([draft.lovers[0], draft.lovers[1]] as [number, number]) : null;
  const nextStatus: Record<string, ManualStepStatus> = { ...draft.stepStatus };
  const nextNotes = { ...draft.notes };
  if (typeof input.note === "string") {
    const clean = input.note.trim().slice(0, 200);
    if (clean) nextNotes[step.id] = clean;
    else delete nextNotes[step.id];
  }

  if (!available) {
    if (input.mode === "record" && (input.target != null || input.target2 != null || input.save || input.poison != null || input.curse)) {
      return { error: "Vai này không còn khả năng hành động trong đêm nay." };
    }
    nextStatus[step.id] = "unavailable";
    return {
      draft: {
        ...draft,
        revision: draft.revision + 1,
        previewedRevision: null,
        stepStatus: nextStatus,
        notes: nextNotes,
      },
    };
  }

  const validSeat = (s: number | null | undefined): s is number =>
    typeof s === "number" && Number.isInteger(s) && Object.hasOwn(roles, String(s));
  const aliveSeat = (s: number | null | undefined): s is number => validSeat(s) && isAlive(game, s);

  if (input.mode === "skip") {
    if (step.id === "guard") nextTonight.guard = null;
    else if (step.id === "wolf") {
      nextTonight.wolf = null;
      nextTonight.wolf2 = null;
      nextTonight.curse = false;
    } else if (step.id === "witch") {
      nextTonight.save = false;
      nextTonight.poison = null;
    } else if (step.id === "cupid") {
      nextLovers = null;
    } else {
      delete nextTonight.picks[step.id];
    }
    nextStatus[step.id] = "skipped";
    return {
      draft: {
        ...draft,
        revision: draft.revision + 1,
        previewedRevision: null,
        tonight: nextTonight,
        lovers: nextLovers,
        stepStatus: nextStatus,
        notes: nextNotes,
      },
    };
  }

  switch (step.action) {
    case "none":
      break;
    case "cupid": {
      if (!aliveSeat(input.target) || !aliveSeat(input.target2) || input.target === input.target2) {
        return { error: "Thần tình yêu cần chọn 2 người khác nhau còn sống." };
      }
      nextLovers = [input.target, input.target2];
      break;
    }
    case "guard": {
      if (!aliveSeat(input.target)) return { error: "Chọn một người còn sống để bảo vệ." };
      if (input.target === game.guardLast) return { error: "Không được bảo vệ cùng một người 2 đêm liên tiếp." };
      nextTonight.guard = input.target;
      break;
    }
    case "wolfKill": {
      if (!aliveSeat(input.target)) return { error: "Chọn một mục tiêu còn sống cho Bầy Sói." };
      nextTonight.wolf = input.target;
      if (input.target2 != null) {
        if (!canSecondWolfBite(game, roles)) return { error: "Đêm nay Bầy Sói không có lượt cắn thứ hai." };
        if (!aliveSeat(input.target2) || input.target2 === input.target) {
          return { error: "Mục tiêu cắn thứ hai phải là người khác còn sống." };
        }
        nextTonight.wolf2 = input.target2;
      } else {
        nextTonight.wolf2 = null;
      }
      if (input.curse) {
        const hasAlpha = Object.keys(roles).map(Number).some((s) => isAlive(game, s) && hasRolePower(game, roles, s, "alphawolf"));
        if (!hasAlpha || game.alphaUsed) return { error: "Không thể dùng lời nguyền Sói nguyền." };
        if (isWolfSeat(game, roles, input.target)) return { error: "Không thể nguyền một người đã thuộc phe Sói." };
        nextTonight.curse = true;
      } else {
        nextTonight.curse = false;
      }
      break;
    }
    case "witch": {
      const save = Boolean(input.save);
      if (save && game.witchSaveUsed) return { error: "Bình cứu đã dùng hết." };
      if (save && nextTonight.wolf == null) return { error: "Chưa có nạn nhân bị Sói cắn để cứu." };
      if (input.poison != null) {
        if (game.witchPoisonUsed) return { error: "Bình độc đã dùng hết." };
        if (!aliveSeat(input.poison)) return { error: "Mục tiêu đầu độc phải còn sống." };
      }
      nextTonight.save = save;
      nextTonight.poison = input.poison ?? null;
      break;
    }
    case "medium": {
      if (!validSeat(input.target) || isAlive(game, input.target)) {
        return { error: "Thầy đồng chỉ hỏi được người đã chết." };
      }
      nextTonight.picks[step.id] = [input.target];
      break;
    }
    case "charm": {
      const chosen = [input.target, input.target2].filter((s): s is number => s != null);
      if (chosen.length === 0 || chosen.length > 2) return { error: "Chọn 1 hoặc 2 người để bỏ bùa." };
      if (new Set(chosen).size !== chosen.length) return { error: "Hai người bị bỏ bùa phải khác nhau." };
      for (const s of chosen) {
        if (!aliveSeat(s) || hasRolePower(game, roles, s, "piper") || game.charmed.includes(s)) {
          return { error: "Mục tiêu bỏ bùa không hợp lệ." };
        }
      }
      nextTonight.picks[step.id] = chosen;
      break;
    }
    case "kill": {
      if (!aliveSeat(input.target)) return { error: "Mục tiêu phải còn sống." };
      if (step.id === "whitewolf" && (!isWolfSeat(game, roles, input.target) || hasRolePower(game, roles, input.target, "whitewolf"))) {
        return { error: "Sói trắng chỉ được giết người thuộc bầy Sói." };
      }
      if (step.id === "serialkiller" && hasRolePower(game, roles, input.target, "serialkiller")) {
        return { error: "Sát nhân không thể tự chọn chính mình." };
      }
      nextTonight.picks[step.id] = [input.target];
      break;
    }
    case "seer":
    case "isSeer":
    case "fox": {
      if (!aliveSeat(input.target)) return { error: "Mục tiêu phải còn sống." };
      nextTonight.picks[step.id] = [input.target];
      break;
    }
  }

  nextStatus[step.id] = "recorded";
  return {
    draft: {
      ...draft,
      revision: draft.revision + 1,
      previewedRevision: null,
      tonight: nextTonight,
      lovers: nextLovers,
      stepStatus: nextStatus,
      notes: nextNotes,
    },
  };
}

export function previewManualNight(
  game: GameState,
  roles: Roles,
  draft: ManualNightDraft,
): ManualNightPreview {
  const base = cloneGame(game);
  base.tonight = {
    ...draft.tonight,
    picks: Object.fromEntries(Object.entries(draft.tonight.picks).map(([k, v]) => [k, [...v]])),
  };
  if (draft.lovers) base.lovers = [draft.lovers[0], draft.lovers[1]];

  const resolved = resolveNight(base, roles);
  const nextGame = resolved.g;
  const seatNums = Object.keys(roles).map(Number);
  const bear = seatNums.find((s) => hasRolePower(nextGame, roles, s, "beartamer") && isAlive(nextGame, s));
  const bearGrowl = bear != null
    ? aliveNeighbors(nextGame, roles, bear).some((x) => isWolfSeat(nextGame, roles, x))
    : null;

  const causes: Record<string, string> = {};
  for (const s of resolved.died) {
    causes[String(s)] = nextGame.dead[String(s)] ?? "Đã tử vong";
  }
  const converted = nextGame.converted.filter((s) => !game.converted.includes(s));
  const winner = checkWinner(nextGame, roles);
  if (winner) nextGame.winner = winner;

  const incompleteSteps = Object.entries(draft.stepStatus)
    .filter(([, status]) => status === "pending")
    .map(([id]) => id);

  const announcement: PublicAnnouncement = winner
    ? { kind: "win", winner }
    : {
        kind: "night",
        deadSeats: resolved.died,
        ...(bearGrowl !== null ? { bearGrowl } : {}),
      };

  return {
    gameNo: draft.gameNo,
    night: draft.night,
    draftRevision: draft.revision,
    died: resolved.died,
    causes,
    notes: resolved.notes,
    bearGrowl,
    converted,
    pendingHunter: nextGame.pendingHunter,
    winner,
    incompleteSteps,
    nextGame,
    announcement,
  };
}

export function commitManualNight(
  game: GameState,
  roles: Roles,
  draft: ManualNightDraft,
  seatNames: Record<string, string>,
  prevPublicRevision: number,
): { game?: GameState; publicState?: PublicGameState; preview?: ManualNightPreview; facts?: StoryFact[]; error?: string } {
  if (game.phase.kind !== "night" || game.pendingHunter || game.winner) {
    return { error: "Không thể công bố trời sáng lúc này." };
  }
  const preview = previewManualNight(game, roles, draft);
  let next = cloneGame(game);
  next.tonight = {
    ...draft.tonight,
    picks: Object.fromEntries(Object.entries(draft.tonight.picks).map(([k, v]) => [k, [...v]])),
  };
  if (draft.lovers) next.lovers = [draft.lovers[0], draft.lovers[1]];

  const tt = validTonight(next, roles);
  const p = tt.picks;
  const summary: string[] = [];
  const present = (id: RoleId) => Object.values(roles).includes(id);
  if (present("guard")) summary.push(`🛡️ Bảo vệ ${formatSeat(tt.guard, seatNames)}`);
  summary.push(`🐺 Sói cắn ${formatSeat(tt.wolf, seatNames)}${tt.wolf2 != null ? ` + ${formatSeat(tt.wolf2, seatNames)}` : ""}${tt.curse ? " (nguyền)" : ""}`);
  if (p.seer?.[0] != null) summary.push(`🔮 Soi ${formatSeat(p.seer[0], seatNames)}`);
  if (p.wolfseer?.[0] != null) summary.push(`👁️ Sói tiên tri xem ${formatSeat(p.wolfseer[0], seatNames)}`);
  if (p.sorcerer?.[0] != null) summary.push(`🧙 Pháp sư xem ${formatSeat(p.sorcerer[0], seatNames)}`);
  if (p.fox?.[0] != null) summary.push(`🦊 Cáo đánh hơi ${formatSeat(p.fox[0], seatNames)}`);
  if (p.medium?.[0] != null) summary.push(`🕯️ Thầy đồng hỏi ${formatSeat(p.medium[0], seatNames)}`);
  if (tt.save && tt.wolf != null) summary.push(`💚 Phù thủy cứu ${formatSeat(tt.wolf, seatNames)}`);
  if (tt.poison != null) summary.push(`☠️ Phù thủy độc ${formatSeat(tt.poison, seatNames)}`);
  if (p.serialkiller?.[0] != null) summary.push(`🔪 Sát nhân chọn ${formatSeat(p.serialkiller[0], seatNames)}`);
  if (p.whitewolf?.[0] != null) summary.push(`🤍 Sói trắng chọn ${formatSeat(p.whitewolf[0], seatNames)}`);
  if (p.piper?.length) summary.push(`🎶 Bỏ bùa ${p.piper.map((s) => formatSeat(s, seatNames)).join(", ")}`);

  next = addLog(next, summary.join(" · "));
  for (const [stepId, note] of Object.entries(draft.notes)) {
    if (note.trim()) next = addLog(next, `📝 [${stepId}] ${note.trim()}`, "note");
  }

  const r = resolveNight(next, roles);
  next = { ...r.g, phase: game.phase };
  for (const note of r.notes) next = addLog(next, note);
  for (const s of r.died) {
    next = addLog(next, `💀 ${formatSeat(s, seatNames)} chết (${next.dead[String(s)] ?? ""})`, "death");
  }

  let announce = r.died.length
    ? `Đêm qua ${r.died.map((s) => formatSeat(s, seatNames)).join(", ")} đã chết.`
    : "Đêm qua là một đêm bình yên, không ai chết.";
  if (preview.bearGrowl !== null) {
    announce += preview.bearGrowl ? " 🐻 Con gấu GẦM!" : " 🐻 Con gấu im lặng.";
  }

  next = { ...next, phase: r.g.phase, tonight: emptyTonight(), announce };
  const winner = checkWinner(next, roles);
  if (winner) next = { ...next, winner };

  const publicState = toPublicGameState(next, draft.gameNo, prevPublicRevision + 1, {
    kind: "night",
    deadSeats: r.died,
    ...(preview.bearGrowl !== null ? { bearGrowl: preview.bearGrowl } : {}),
  });
  const facts: StoryFact[] = [];
  const action = (id: NightAction, targets: (number | null)[]) => {
    const seats = targets.filter((seat): seat is number => seat !== null);
    if (seats.length) facts.push({ kind: "nightAction", action: id, seats });
  };
  if (draft.lovers) facts.push({ kind: "lovers", seats: draft.lovers });
  const powers = ["seer", "wolfseer", "sorcerer", "fox", "medium", "serialkiller", "whitewolf", "piper"] as const;
  for (const { id } of NIGHT_STEPS) {
    if (id === "guard") action("guard", [tt.guard]);
    if (id === "wolf") {
      action("bite", [tt.wolf, tt.wolf2]);
      if (tt.curse) action("curse", [tt.wolf]);
    }
    if (id === "witch") {
      if (tt.save) action("save", [tt.wolf]);
      action("poison", [tt.poison]);
    }
    const power = powers.find((key) => key === id);
    if (power && p[power]) action(power, p[power]);
  }
  facts.push(...r.outcomes.map((effect) => effect.kind === "resolvedDeath" ? deathFact(effect.seat, effect.cause) : effect));
  if (preview.bearGrowl !== null) facts.push({ kind: "bear", growl: preview.bearGrowl });
  facts.push({ kind: "morning", deaths: r.died.length });
  return { game: next, publicState, preview, facts };
}

export function commitManualDay(
  game: GameState,
  roles: Roles,
  seat: number | null,
  seatNames: Record<string, string>,
  gameNo: number,
  prevPublicRevision: number,
  record = true,
): { game?: GameState; publicState?: PublicGameState; error?: string } {
  if (game.phase.kind !== "day" || game.dayVoteDone || game.pendingHunter || game.winner) {
    return { error: "Không thể ghi nhận biểu quyết ban ngày lúc này." };
  }
  if (seat !== null && (!Object.hasOwn(roles, String(seat)) || !isAlive(game, seat))) {
    return { error: "Chỉ có thể treo cổ người chơi còn sống." };
  }
  const r = seat === null ? { g: game, died: [] } : hang(game, roles, seat);
  let next = { ...r.g, dayVoteDone: true };
  if (record) {
    next = addLog(next, seat === null ? "🗳️ Không treo cổ ai." : `🗳️ Treo cổ ${formatSeat(seat, seatNames)}`);
    if (r.note) next = addLog(next, r.note);
    for (const s of r.died) {
      next = addLog(next, `💀 ${formatSeat(s, seatNames)} chết (${next.dead[String(s)] ?? ""})`, "death");
    }
  }
  const winner = r.winner ?? checkWinner(next, roles);
  if (next.pendingHunter && r.winner) next = { ...next, manualDeferredWinner: r.winner };
  if (!next.pendingHunter && winner) next = { ...next, winner };

  return {
    game: next,
    publicState: toPublicGameState(next, gameNo, prevPublicRevision + 1, r.died.length ? { kind: "deaths", deadSeats: r.died } : null),
  };
}

export function commitManualHunter(
  game: GameState,
  roles: Roles,
  seat: number | null,
  seatNames: Record<string, string>,
  gameNo: number,
  prevPublicRevision: number,
  record = true,
): { game?: GameState; publicState?: PublicGameState; error?: string } {
  if (!game.pendingHunter) return { error: "Không có lượt Thợ săn đang chờ." };
  let next: GameState = { ...game, pendingHunter: false, winner: null };
  let diedSeats: number[] = [];
  if (seat != null) {
    if (!Object.hasOwn(roles, String(seat)) || !isAlive(game, seat)) {
      return { error: "Mục tiêu Thợ săn phải là người còn sống." };
    }
    const r = kill(next, roles, seat, "Bị Thợ săn bắn");
    next = r.g;
    diedSeats = r.died;
    if (record) {
      next = addLog(next, `🔫 Thợ săn bắn ${formatSeat(seat, seatNames)}`);
      for (const s of r.died) {
        next = addLog(next, `💀 ${formatSeat(s, seatNames)} chết (${next.dead[String(s)] ?? ""})`, "death");
      }
    }
  } else if (record) {
    next = addLog(next, "🔫 Thợ săn không bắn ai.");
  }
  const winner = next.manualDeferredWinner ?? game.winner ?? checkWinner(next, roles);
  delete next.manualDeferredWinner;
  if (next.pendingHunter && (game.manualDeferredWinner ?? game.winner)) {
    next.manualDeferredWinner = game.manualDeferredWinner ?? game.winner ?? undefined;
  } else if (!next.pendingHunter) {
    next.winner = winner;
  }

  return {
    game: next,
    publicState: toPublicGameState(next, gameNo, prevPublicRevision + 1, diedSeats.length ? { kind: "deaths", deadSeats: diedSeats } : null),
  };
}

export function startManualNextNight(
  game: GameState,
  roles: Roles,
  gameNo: number,
  prevPublicRevision: number,
): { game?: GameState; draft?: ManualNightDraft; publicState?: PublicGameState; error?: string } {
  if (game.phase.kind !== "day" || !game.dayVoteDone || game.pendingHunter || game.winner) {
    return { error: "Chưa hoàn tất ban ngày hoặc còn bước bắt buộc chưa xử lý." };
  }
  const next = startNight(game);
  const draft = initManualNightDraft(next, roles, gameNo);
  return {
    game: next,
    draft,
    publicState: toPublicGameState(next, gameNo, prevPublicRevision + 1, null),
  };
}

export function applyManualOverride(
  game: GameState,
  roles: Roles,
  input: ManualOverrideInput,
  seatNames: Record<string, string>,
  gameNo: number,
  prevPublicRevision: number,
): { game?: GameState; publicState?: PublicGameState; error?: string } {
  const reason = input.reason.trim().slice(0, 200);
  if (!reason) return { error: "Điều chỉnh thủ công cần ghi rõ lý do." };

  let next = cloneGame(game);
  let publicChanged = false;

  switch (input.kind) {
    case "note": {
      return { game: addLog(next, `🛠️ [Ghi chú quản trò] ${reason}`, "note") };
    }
    case "kill": {
      if (input.seat == null || !Object.hasOwn(roles, String(input.seat)) || !isAlive(next, input.seat)) {
        return { error: "Ghế cần loại không hợp lệ hoặc đã tử vong." };
      }
      const r = kill(next, roles, input.seat, `Điều chỉnh: ${reason}`);
      next = r.g;
      next = addLog(next, `🛠️ [Override] Loại ${formatSeat(input.seat, seatNames)} — Lý do: ${reason}`, "death");
      for (const s of r.died) {
        if (s !== input.seat) {
          next = addLog(next, `💀 ${formatSeat(s, seatNames)} chết (${next.dead[String(s)] ?? ""})`, "death");
        }
      }
      publicChanged = true;
      break;
    }
    case "revive": {
      if (input.seat == null || !Object.hasOwn(roles, String(input.seat)) || isAlive(next, input.seat)) {
        return { error: "Ghế cần hồi sinh phải đang ở trạng thái đã tử vong." };
      }
      delete next.dead[String(input.seat)];
      next.winner = null;
      next = addLog(next, `🛠️ [Override] Hồi sinh ${formatSeat(input.seat, seatNames)} — Lý do: ${reason}`, "note");
      publicChanged = true;
      break;
    }
    case "setLovers": {
      if (input.lovers == null) {
        next.lovers = null;
        next = addLog(next, `🛠️ [Override] Xóa cặp đôi — Lý do: ${reason}`, "note");
      } else {
        const [a, b] = input.lovers;
        if (a === b || !Object.hasOwn(roles, String(a)) || !Object.hasOwn(roles, String(b))) {
          return { error: "Cặp đôi cần 2 ghế hợp lệ khác nhau." };
        }
        next.lovers = [a, b];
        next = addLog(next, `🛠️ [Override] Đổi cặp đôi: ${formatSeat(a, seatNames)} & ${formatSeat(b, seatNames)} — Lý do: ${reason}`, "note");
      }
      break;
    }
  }

  const winner = checkWinner(next, roles);
  next.winner = winner;

  return {
    game: next,
    publicState: publicChanged
      ? toPublicGameState(next, gameNo, prevPublicRevision + 1, null)
      : undefined,
  };
}

export function toPublicGameState(
  game: GameState,
  gameNo: number,
  publicRevision: number,
  announcement: PublicAnnouncement | null = null,
): PublicGameState {
  const deadSeats = Object.keys(game.dead)
    .map(Number)
    .filter((n) => Number.isInteger(n))
    .sort((a, b) => a - b);
  return {
    gameNo,
    publicRevision,
    phase: { kind: game.phase.kind, n: game.phase.n },
    status: announcement?.kind === "win" && !game.pendingHunter ? "finished" : "playing",
    deadSeats,
    announcement,
    pendingHunter: false,
  };
}

export function resolvePlayerRole(
  roles: Roles | null,
  game: GameState | null,
  seat: number | null,
): RoleId | null {
  if (!roles || seat == null) return null;
  if (game?.converted?.includes(seat)) return "wolf";
  return roles[String(seat)] ?? null;
}

export function describeStepAction(step: NightStep, roles: Roles, game: GameState): {
  title: string;
  holders: number[];
  available: boolean;
  isWolfPack: boolean;
  isApprenticeSeer: boolean;
} {
  const holders = nightHolders(game, roles, step);
  const available = isStepAvailable(game, roles, step);
  const isWolfPack = step.id === "wolf" || step.id === "wolfmeet";
  const isApprenticeSeer = step.id === "seer" && holders.some((s) => roles[String(s)] === "apprentice");
  const lead = ROLES[isApprenticeSeer ? "apprentice" : step.roles[0]];
  return {
    title: isWolfPack ? "🐺 Bầy Sói" : `${lead.icon} ${lead.name}`,
    holders,
    available,
    isWolfPack,
    isApprenticeSeer,
  };
}

export function phaseLabelText(p: Phase): string {
  return phaseLabel(p);
}
