import { hasRolePower, isAlive, type GameState, type Roles } from "./game.ts";
import { commitManualDay, commitManualHunter } from "./manual.ts";

export type DayDecision =
  | { kind: "direct"; seat: number | null }
  | { kind: "tally"; votes: Record<string, number>; abstentions: number | null; complete: boolean };

export interface DayDraft {
  day: number;
  revision: number;
  decision: DayDecision;
}

export interface DayReview {
  reference: string;
  gameRevision: number;
  draftRevision: number | null;
  seat: number | null;
  deaths: number[];
  causes: Record<string, string>;
  revealed: number[];
  pendingHunter: boolean;
  winner: string | null;
}

export const dayCandidates = (game: GameState, roles: Roles) =>
  Object.keys(roles).map(Number).filter((seat) => isAlive(game, seat));

export const dayVoters = (game: GameState, roles: Roles) =>
  dayCandidates(game, roles).filter((seat) => !(game.revealed.includes(seat) && hasRolePower(game, roles, seat, "idiot")));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function parseDayDecision(game: GameState, roles: Roles, input: unknown): DayDecision | null {
  if (!isRecord(input)) return null;
  const seats = dayCandidates(game, roles);
  if (input.kind === "direct") {
    const seat = input.seat;
    return seat === null || (typeof seat === "number" && seats.includes(seat)) ? { kind: "direct", seat } : null;
  }
  if (input.kind !== "tally" || !isRecord(input.votes) || typeof input.complete !== "boolean") return null;
  const budget = dayVoters(game, roles).length;
  const valid = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= budget;
  if (input.abstentions !== null && !valid(input.abstentions)) return null;
  let total = input.abstentions ?? 0;
  const votes: Record<string, number> = {};
  if (Object.keys(input.votes).length > seats.length) return null;
  for (const [id, count] of Object.entries(input.votes)) {
    if (!seats.some((seat) => String(seat) === id) || !valid(count)) return null;
    votes[id] = count;
    total += count;
  }
  return total <= budget ? { kind: "tally", votes, abstentions: input.abstentions, complete: input.complete } : null;
}

export function resolveDayDecision(game: GameState, roles: Roles, input: DayDecision): { seat: number | null } | { error: string } {
  if (input.kind === "direct") return { seat: input.seat };
  if (dayVoters(game, roles).some((seat) => hasRolePower(game, roles, seat, "mayor"))) {
    return { error: "Có Trưởng làng còn quyền bỏ phiếu. Hãy dùng Chọn trực tiếp theo kết quả tại bàn." };
  }
  if (!input.complete) return { error: "Cần xác nhận đã đếm xong." };
  const entries = Object.entries(input.votes);
  const highest = Math.max(0, ...entries.map(([, count]) => count));
  if (!highest) return { error: "Chưa có phiếu cho ứng viên. Hãy đếm lại hoặc chọn Không treo ai." };
  const leaders = entries.filter(([, count]) => count === highest).map(([seat]) => seat);
  if (leaders.length > 1) {
    return { error: `Hòa phiếu ở ghế ${leaders.join(", ")}. Hãy đếm lại hoặc dùng Chọn trực tiếp theo luật tại bàn.` };
  }
  return { seat: Number(leaders[0]) };
}

export function reviewDayAction(
  kind: "day" | "hunter",
  game: GameState,
  roles: Roles,
  seat: number | null,
  names: Record<string, string>,
  gameNo: number,
  publicRevision: number,
  record = false,
) {
  const resolve = kind === "day" ? commitManualDay : commitManualHunter;
  const result = resolve(game, roles, seat, names, gameNo, publicRevision, record);
  if (!result.game || !result.publicState) return { error: result.error ?? "Không thể ghi nhận biểu quyết." };
  const next = result.game;
  const deaths = Object.keys(next.dead).map(Number).filter((n) => isAlive(game, n));
  return {
    game: next,
    publicState: result.publicState,
    review: {
      seat,
      deaths,
      causes: Object.fromEntries(deaths.map((n) => [n, next.dead[String(n)]])),
      revealed: next.revealed.filter((n) => !game.revealed.includes(n)),
      pendingHunter: next.pendingHunter,
      winner: next.pendingHunter ? null : next.winner,
    },
  };
}
