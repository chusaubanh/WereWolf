import {
  addLog, checkWinner, hang, hasRolePower, isAlive, kill, nightHolders, resolveNight, seerSeesWolf, startNight, wolfChiefSeat,
  type GameState, type Roles,
} from "./game.ts";
import { NIGHT_STEPS, type RoleId } from "./roles.ts";

export const GUIDED_ROLES: readonly RoleId[] = ["villager", "seer", "guard", "witch", "hunter", "cupid", "elder", "wolf", "cursed", "wolfchief"];

const SLEEP_MS = 30_000;
const NEWS_MS = 15_000;
const VOTE_MS = 30_000;

type Stage = "ready" | "settle" | "call" | "task" | "announce" | "discussion" | "vote" | "verdict" | "finished";
type Special = "lovers" | "hunter";
type Choice = { targets: number[]; save: boolean };

export type Guided = {
  stage: Stage;
  turn: number;
  deadline: number | null;
  discussionMinutes: 3 | 5;
  index: number;
  special: Special | null;
  replies: Record<string, Choice>;
  dead: number[];
  deaths: number[];
  afterHunter: "announce" | "verdict";
};

export type GuidedTask = {
  id: string;
  title: string;
  picks: string[];
  options: number[];
  allowSave?: boolean;
  bitten?: number;
  info?: string;
  sent?: boolean;
  selection?: number;
  pack?: { seat: number; target: number | null; submitted: boolean }[];
};

export type GuidedView = {
  stage: Exclude<Stage, "call" | "task"> | "night" | "counting";
  turn: number;
  day: number;
  deadline: number | null;
  durationSeconds: number | null;
  serverNow: number;
  dead: number[];
  deaths: number[];
  winner: string | null;
  task?: GuidedTask;
};

export function newGuided(discussionMinutes: 3 | 5): Guided {
  return { stage: "ready", turn: 0, deadline: null, discussionMinutes, index: 0, special: null, replies: {}, dead: [], deaths: [], afterHunter: "announce" };
}

function move(state: Guided, stage: Stage, deadline: number | null = null) {
  state.stage = stage;
  state.deadline = deadline;
  state.turn++;
  state.replies = {};
}

const aliveSeats = (game: GameState, roles: Roles) => Object.keys(roles).map(Number).filter((seat) => isAlive(game, seat));

function stepAt(state: Guided, game: GameState, roles: Roles) {
  const deck = Object.values(roles);
  return NIGHT_STEPS.filter((step) => step.roles.some((role) => deck.includes(role))
    && (!step.firstNightOnly || game.phase.n === 1)
    && (!step.evenNightsOnly || game.phase.n % 2 === 0))[state.index];
}

export function guidedActors(state: Guided, game: GameState, roles: Roles): number[] {
  if (state.stage === "vote") return aliveSeats(game, roles);
  if (state.special === "lovers") return (game.lovers ?? []).filter((seat) => isAlive(game, seat));
  if (state.special === "hunter") return Object.keys(game.dead).map(Number).filter((seat) => hasRolePower(game, roles, seat, "hunter"));
  const step = stepAt(state, game, roles);
  return step ? nightHolders(game, roles, step).filter((seat) => isAlive(game, seat)) : [];
}

export function guidedCall(state: Guided, game: GameState, roles: Roles): string {
  if (state.special === "hunter") return "Thợ săn hãy mở mắt. Nếu có lượt bắn trên điện thoại, hãy chọn rồi nhắm lại.";
  if (state.special === "lovers") return "Cả làng nhìn riêng vào điện thoại. Ai có thông báo ghép đôi hãy đọc, rồi cả làng nhắm mắt lại.";
  const step = stepAt(state, game, roles);
  switch (step?.id) {
    case "cupid": return "Thần tình yêu hãy thức dậy và chọn hai người để ghép đôi.";
    case "wolfmeet": return "Ma Sói hãy thức dậy và nhận mặt bầy.";
    case "guard": return "Bảo vệ hãy thức dậy và chọn người cần bảo vệ.";
    case "wolf": return "Ma Sói hãy thức dậy và chọn mục tiêu.";
    case "seer": return "Tiên tri hãy thức dậy và chọn người để soi.";
    case "witch": return "Phù thủy hãy thức dậy và chọn dùng bình trên điện thoại.";
    default: return "Nhắc cả làng giữ im lặng.";
  }
}

export function guidedTask(state: Guided, game: GameState, roles: Roles, seat: number, names: Record<string, string>): GuidedTask | undefined {
  if ((state.stage !== "task" && state.stage !== "vote") || !guidedActors(state, game, roles).includes(seat)) return;
  const id = state.stage === "vote" ? "vote" : state.special ?? stepAt(state, game, roles)?.id;
  if (!id) return;
  const alive = aliveSeats(game, roles);
  const name = (s: number) => `Ghế ${s} · ${names[String(s)] ?? s}`;
  const sent = state.replies[String(seat)];
  const task: GuidedTask = { id, title: "", picks: [], options: alive, sent: Boolean(sent) };
  switch (id) {
    case "vote": return { ...task, title: "Bỏ phiếu treo cổ", picks: ["Người bạn chọn"], options: alive.filter((s) => s !== seat) };
    case "lovers": return { ...task, title: "Cặp đôi", info: `Bạn được ghép với ${name(game.lovers!.find((s) => s !== seat)!)}.` };
    case "wolfmeet": {
      const peers = guidedActors(state, game, roles).filter((s) => s !== seat);
      return { ...task, title: "Nhận mặt bầy Sói", info: peers.length ? peers.map(name).join(", ") : "Bạn là Sói duy nhất." };
    }
    case "cupid": return { ...task, title: "Ghép đôi", picks: ["Người thứ nhất", "Người thứ hai"] };
    case "wolf": return {
      ...task,
      title: hasRolePower(game, roles, seat, "wolfchief") ? "Sói Trùm chốt mục tiêu cho bầy" : "Chọn mục tiêu cho bầy Sói",
      picks: ["Người bị cắn"],
      selection: sent?.targets[0],
      pack: guidedActors(state, game, roles).map((wolf) => {
        const ballot = state.replies[String(wolf)];
        return { seat: wolf, target: ballot?.targets[0] ?? null, submitted: Boolean(ballot) };
      }),
    };
    case "guard": return { ...task, title: "Bảo vệ", picks: ["Người cần bảo vệ"], options: alive.filter((s) => s !== game.guardLast) };
    case "seer": {
      const target = sent?.targets[0];
      return { ...task, title: "Tiên tri", picks: ["Người cần soi"], options: alive.filter((s) => s !== seat),
        info: target == null ? undefined : `${name(target)}: ${seerSeesWolf(game, roles, target) ? "Là Sói" : "Không phải Sói"}.` };
    }
    case "witch": return { ...task, title: "Phù thủy", picks: game.witchPoisonUsed ? [] : ["Người dùng bình độc"],
      allowSave: !game.witchSaveUsed && game.tonight.wolf != null, bitten: game.tonight.wolf ?? undefined };
    case "hunter": return { ...task, title: "Lượt cuối của Thợ săn", picks: ["Người bạn chọn"] };
  }
}

export function guidedPublic(state: Guided, game: GameState, roles: Roles, seat: number | null, names: Record<string, string>, now: number): GuidedView {
  const stage = state.stage;
  const midTask = stage === "call" || stage === "task";
  const task = seat == null ? undefined : guidedTask(state, game, roles, seat, names);
  const durations = { settle: SLEEP_MS, announce: NEWS_MS, discussion: state.discussionMinutes * 60_000, vote: VOTE_MS };
  const duration = stage in durations ? durations[stage as keyof typeof durations] : null;
  return {
    stage: midTask ? game.phase.kind === "night" || state.afterHunter === "announce" ? "night" : "counting" : stage,
    day: game.phase.n,
    turn: midTask && !task ? 0 : state.turn,
    deadline: state.deadline,
    durationSeconds: duration == null ? null : duration / 1000,
    serverNow: now,
    dead: state.dead,
    deaths: state.deaths,
    winner: state.stage === "verdict" || state.stage === "finished" ? game.winner : null,
    task,
  };
}

export function guidedAnswer(state: Guided, game: GameState, roles: Roles, seat: number, turn: unknown, targets: unknown, save: unknown): string | null {
  if (turn !== state.turn) return "Lượt vừa thay đổi.";
  const task = guidedTask(state, game, roles, seat, {});
  if (!task) return "Bạn không có thao tác trong lượt này.";
  if (task.sent && task.id !== "wolf") return null;
  if (!Array.isArray(targets) || targets.length > task.picks.length || new Set(targets).size !== targets.length
    || targets.some((s) => typeof s !== "number" || !task.options.includes(s)) || (save === true && !task.allowSave)) {
    return "Lựa chọn không hợp lệ.";
  }
  if (task.id === "cupid" && targets.length === 1) return "Hãy chọn đủ hai người hoặc bỏ lượt.";
  state.replies[String(seat)] = { targets, save: save === true };
  return null;
}

function mostVotes(replies: Guided["replies"]): number | null {
  const counts = new Map<number, number>();
  for (const { targets: [seat] } of Object.values(replies)) {
    if (seat != null) counts.set(seat, (counts.get(seat) ?? 0) + 1);
  }
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  return ranked[0] && ranked[0][1] !== ranked[1]?.[1] ? ranked[0][0] : null;
}

function recordDeaths(game: GameState, deaths: number[]) {
  for (const seat of deaths) game = addLog(game, `Ghế ${seat} · ${game.dead[String(seat)]}`, "death");
  return game;
}

function publish(state: Guided, game: GameState, roles: Roles, now: number): GameState {
  const dead = Object.keys(game.dead).map(Number);
  state.deaths = dead.filter((seat) => !state.dead.includes(seat));
  state.dead = dead;
  state.special = null;
  const winner = game.winner ?? checkWinner(game, roles);
  if (winner && !game.winner) game = addLog({ ...game, winner }, winner, "win");
  const morning = state.afterHunter === "announce";
  move(state, morning ? "announce" : "verdict", morning ? now + NEWS_MS : null);
  return game;
}

function resolve(state: Guided, game: GameState, roles: Roles, when: Guided["afterHunter"], now: number) {
  state.afterHunter = when;
  if (game.pendingHunter) {
    state.special = "hunter";
    move(state, "call");
    return game;
  }
  return publish(state, game, roles, now);
}

/** Tiến đồng hồ theo hạn máy chủ, kể cả khi máy quản trò đóng trang hoặc mất kết nối. */
export function tickGuided(state: Guided, game: GameState, roles: Roles, now: number): GameState {
  while (state.deadline != null && state.deadline <= now) {
    const deadline = state.deadline;
    switch (state.stage) {
      case "settle":
        move(state, "call");
        break;
      case "announce":
        move(state, game.winner ? "finished" : "discussion", game.winner ? null : deadline + state.discussionMinutes * 60_000);
        break;
      case "discussion":
        move(state, "vote", deadline + VOTE_MS);
        break;
      case "vote": {
        const picked = mostVotes(state.replies);
        game = addLog({ ...game, dayVoteDone: true }, picked == null ? "Bỏ phiếu: không ai bị treo cổ." : `Bỏ phiếu: ghế ${picked} được chọn.`);
        if (picked != null) {
          const result = hang(game, roles, picked);
          game = recordDeaths(result.g, result.died);
          if (result.note) game = addLog(game, result.note);
          if (result.winner) game = addLog({ ...game, winner: result.winner }, result.winner, "win");
        }
        game = resolve(state, game, roles, "verdict", deadline);
        break;
      }
      default: return game;
    }
  }
  return game;
}

/** Quản trò điều khiển các lượt cần đọc thành tiếng. */
export function nextGuided(state: Guided, game: GameState, roles: Roles, now: number): GameState | null {
  switch (state.stage) {
    case "ready":
      move(state, "settle", now + SLEEP_MS);
      return game;
    case "verdict":
      if (game.winner) {
        move(state, "finished");
        return game;
      }
      state.index = 0;
      state.afterHunter = "announce";
      state.deaths = [];
      move(state, "settle", now + SLEEP_MS);
      return startNight(game);
    case "call":
      move(state, "task");
      return game;
    case "task": {
      const id = state.special ?? stepAt(state, game, roles)?.id;
      const reply = Object.values(state.replies)[0];
      const target = reply?.targets[0] ?? null;
      if (id === "hunter") {
        game = { ...game, pendingHunter: false };
        if (target != null) {
          const result = kill(game, roles, target, "Bị Thợ săn bắn");
          game = recordDeaths(result.g, result.died);
        }
        return publish(state, game, roles, now);
      }
      if (id === "cupid" && reply?.targets.length === 2) {
        const [a, b] = reply.targets;
        game = addLog({ ...game, lovers: [a, b] }, `Thần tình yêu ghép ghế ${a} và ghế ${b}.`);
        state.special = "lovers";
        move(state, "call");
        return game;
      }
      if (id === "guard") {
        game = { ...game, tonight: { ...game.tonight, guard: target } };
        if (target != null) game = addLog(game, `Bảo vệ chọn ghế ${target}.`);
      }
      if (id === "wolf") {
        const chief = wolfChiefSeat(game, roles);
        const wolf = chief == null ? mostVotes(state.replies) : state.replies[String(chief)]?.targets[0] ?? null;
        game = addLog({ ...game, tonight: { ...game.tonight, wolf } }, wolf == null ? "Bầy Sói không chọn được mục tiêu." : `Bầy Sói cắn ghế ${wolf}.`);
      }
      if (id === "seer" && target != null) game = addLog(game, `Tiên tri soi ghế ${target}: ${seerSeesWolf(game, roles, target) ? "Sói" : "không phải Sói"}.`);
      if (id === "witch") {
        game = { ...game, tonight: { ...game.tonight, save: reply?.save === true, poison: target } };
        if (reply?.save) game = addLog(game, `Phù thủy dùng bình cứu cho ghế ${game.tonight.wolf}.`);
        if (target != null) game = addLog(game, `Phù thủy dùng bình độc cho ghế ${target}.`);
      }
      state.special = null;
      state.index++;
      if (stepAt(state, game, roles)) {
        move(state, "call");
        return game;
      }
      const night = resolveNight(game, roles);
      const after = recordDeaths(night.notes.reduce((g, note) => addLog(g, note), { ...night.g, phase: game.phase }), night.died);
      return resolve(state, { ...after, phase: night.g.phase }, roles, "announce", now);
    }
    default: return null;
  }
}
