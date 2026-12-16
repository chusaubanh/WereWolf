import { hasRolePower, isAlive, isBanished, type GameState, type Roles } from "./game.ts";
import { commitManualDay, commitManualHunter, martyrSeat } from "./manual.ts";

export type DayDecision = (
  | { kind: "direct"; seat: number | null }
  | { kind: "tally"; votes: Record<string, number>; abstentions: number | null; complete: boolean; nextVoters?: number[] }
) & { sacrifice?: true };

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
  Object.keys(roles).map(Number).filter((seat) => isAlive(game, seat) && !isBanished(game, seat));

export const dayVoters = (game: GameState, roles: Roles) =>
  dayCandidates(game, roles).filter((seat) => !(game.revealed.includes(seat) && hasRolePower(game, roles, seat, "idiot"))
    && (game.doubleFace?.restrictedVote?.day !== game.phase.n || game.doubleFace.restrictedVote.seats.includes(seat)));

export const scapegoatForDay = (game: GameState, roles: Roles) => game.doubleFace
  ? dayCandidates(game, roles).find((seat) => hasRolePower(game, roles, seat, "scapegoat"))
  : undefined;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function parseDayDecision(game: GameState, roles: Roles, input: unknown): DayDecision | null {
  if (!isRecord(input)) return null;
  if (input.sacrifice !== undefined && (input.sacrifice !== true || martyrSeat(game, roles) === undefined)) return null;
  const sacrifice = input.sacrifice === true ? { sacrifice: true as const } : {};
  const seats = dayCandidates(game, roles);
  if (input.kind === "direct") {
    const seat = input.seat;
    return seat === null || (typeof seat === "number" && seats.includes(seat)) ? { kind: "direct", seat, ...sacrifice } : null;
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
  const nextVoters: unknown = input.nextVoters;
  const scapegoat = scapegoatForDay(game, roles);
  if (nextVoters !== undefined && (scapegoat === undefined || !Array.isArray(nextVoters) || nextVoters.length > seats.length
    || nextVoters.some((seat) => typeof seat !== "number" || seat === scapegoat || !seats.includes(seat))
    || new Set(nextVoters).size !== nextVoters.length)) return null;
  return total <= budget ? { kind: "tally", votes, abstentions: input.abstentions, complete: input.complete, ...sacrifice,
    ...(Array.isArray(nextVoters) && { nextVoters: [...nextVoters].sort((a, b) => a - b) }),
  } : null;
}

export function resolveDayDecision(game: GameState, roles: Roles, input: DayDecision): { seat: number | null; scapegoatVoters?: number[] } | { error: string } {
  if (input.kind === "direct") return { seat: input.seat };
  if (dayVoters(game, roles).some((seat) => hasRolePower(game, roles, seat, "mayor"))) {
    return { error: "Có Trưởng làng còn quyền bỏ phiếu. Hãy dùng Chọn trực tiếp theo kết quả tại bàn." };
  }
  if (dayVoters(game, roles).some((seat) => hasRolePower(game, roles, seat, "pacifist") || hasRolePower(game, roles, seat, "ultimateidiot"))) {
    return { error: "Vai biểu quyết thuận hoặc chống cần Chọn trực tiếp theo kết quả tại bàn." };
  }
  if (!input.complete) return { error: "Cần xác nhận đã đếm xong." };
  const entries = Object.entries(input.votes);
  const highest = Math.max(0, ...entries.map(([, count]) => count));
  if (!highest) return { error: "Chưa có phiếu cho ứng viên. Hãy đếm lại hoặc chọn Không treo ai." };
  const leaders = entries.filter(([, count]) => count === highest).map(([seat]) => seat);
  if (leaders.length > 1) {
    const scapegoat = scapegoatForDay(game, roles);
    if (scapegoat !== undefined) {
      return input.nextVoters?.length ? { seat: scapegoat, scapegoatVoters: input.nextVoters }
        : { error: "Kẻ thế tội cần chọn ít nhất một ghế có quyền bỏ phiếu ngày sau." };
    }
    if (game.doubleFace) return { seat: null };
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
  sacrifice = false,
  scapegoatVoters?: number[],
) {
  const result = kind === "day" ? commitManualDay(game, roles, seat, names, gameNo, publicRevision, record, sacrifice, scapegoatVoters)
    : commitManualHunter(game, roles, seat, names, gameNo, publicRevision, record);
  if (!result.game || !result.publicState) return { error: result.error ?? "Không thể ghi nhận biểu quyết." };
  const next = result.game;
  const deaths = Object.keys(next.dead).map(Number).filter((n) => isAlive(game, n));
  return {
    game: next,
    publicState: result.publicState,
    facts: result.facts ?? [],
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
