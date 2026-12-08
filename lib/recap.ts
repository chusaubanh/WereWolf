import { checkWinner, isAlive, TANNER_WIN, type GameState, type Phase, type Roles } from "./game.ts";
import { ROLES, type RoleId, type Team } from "./roles.ts";

export type NightAction = "guard" | "bite" | "curse" | "save" | "poison" | "seer" | "wolfseer" | "sorcerer" | "fox" | "medium" | "serialkiller" | "whitewolf" | "piper";
type NightOutcome = "guarded" | "saved" | "converted" | "elder";
const deathCauses = ["Bị Sói cắn", "Bị Phù thủy đầu độc", "Bị Sát nhân giết", "Bị Sói trắng giết", "Chết theo người yêu", "Bị treo cổ", "Bị Thợ săn bắn"] as const;
type DeathCause = typeof deathCauses[number] | "Điều chỉnh của quản trò" | "Chưa ghi nhận nguyên nhân";

export type StoryFact =
  | { kind: "setup"; players: number }
  | { kind: "victory"; label: string }
  | { kind: "nightAction"; action: NightAction; seats: number[] }
  | { kind: "nightOutcome"; outcome: NightOutcome; seat: number }
  | { kind: "lovers"; seats: [number, number] | null }
  | { kind: "bear"; growl: boolean }
  | { kind: "morning"; deaths: number }
  | { kind: "vote"; seat: number | null; tally?: { votes: Record<string, number>; abstentions: number | null } }
  | { kind: "immune"; seat: number; role: "prince" | "idiot" }
  | { kind: "hunter"; seat: number | null }
  | { kind: "death"; seat: number; cause: DeathCause }
  | { kind: "revive"; seat: number };

export type StoryBeat = { phase: Phase | { kind: "setup" | "finish"; n: null }; fact: StoryFact };
export interface CommittedStory {
  beats: StoryBeat[];
  partial: boolean;
}

export interface FinishedPlayer {
  seat: number;
  displayName: string;
  initialRoleId: RoleId;
  finalRoleId: RoleId;
  initialFactionId: Team;
  finalFactionId: Team;
  status: "alive" | "dead";
}

export interface PublishedWinner {
  label: string;
  reason?: string;
  faction: Team | null;
  seats: number[];
}
const winnerReasons: Readonly<Record<string, string>> = {
  [TANNER_WIN]: "Kẻ chán đời thắng vì đã bị treo cổ.",
  "🐺 Phe Ma Sói thắng!": "Số Sói còn sống đã bằng hoặc nhiều hơn số người chơi còn lại.",
  "🧑‍🌾 Phe Dân làng thắng!": "Không còn Sói hoặc Sát nhân sống.",
  "💘 Cặp đôi thắng!": "Cặp đôi là hai người sống sót cuối cùng và đủ điều kiện thắng riêng.",
  "🎶 Người thổi sáo thắng!": "Người thổi sáo đã bỏ bùa tất cả những người còn sống khác.",
  "🤍 Sói trắng thắng!": "Sói trắng là người sống sót duy nhất.",
  "🔪 Sát nhân thắng!": "Sát nhân còn sống khi ván chỉ còn tối đa hai người.",
  "Hòa. Không còn ai sống.": "Không ai sống sót.",
};

export interface FinishedGameSnapshot {
  gameNo: number;
  publicRevision: number;
  publishedAt?: number;
  winner: PublishedWinner;
  roster: FinishedPlayer[];
  events: (StoryBeat & { id: string; sequence: number })[];
  coverage: "complete" | "partial";
  stats: { players: number; eliminated: number };
}

export function deathFact(seat: number, cause: string): StoryFact {
  const code = deathCauses.find((candidate) => candidate === cause);
  return { kind: "death", seat, cause: code ?? (cause.startsWith("Điều chỉnh:") ? "Điều chỉnh của quản trò" : "Chưa ghi nhận nguyên nhân") };
}

export function recordStory(story: CommittedStory | undefined, phase: Phase, facts: StoryFact[], partial = false): CommittedStory {
  return { beats: [...(story?.beats ?? []), ...facts.map((fact) => ({ phase, fact }))], partial: !story || story.partial || partial };
}

export function confirmedWinner(game: GameState, roles: Roles): string | null {
  if (!game.winner || game.pendingHunter) return null;
  if (game.winner === TANNER_WIN && Object.keys(roles).some((seat) =>
    roles[seat] === "tanner" && !game.converted.includes(Number(seat)) && game.dead[seat] === "Bị treo cổ")) return TANNER_WIN;
  const result = checkWinner(game, roles);
  return result === game.winner ? result : null;
}

export function buildRecap(
  game: GameState,
  roles: Roles,
  names: Record<string, string>,
  story: CommittedStory | undefined,
  label: string,
  version: { gameNo: number; publicRevision: number; publishedAt?: number },
  published = version.publishedAt !== undefined,
): FinishedGameSnapshot {
  const roster = Object.keys(roles).map(Number).sort((a, b) => a - b).map((seat): FinishedPlayer => {
    const initialRoleId = roles[String(seat)];
    const finalRoleId = game.converted.includes(seat) ? "wolf" : initialRoleId;
    return {
      seat, displayName: names[String(seat)] ?? `#${seat}`, initialRoleId, finalRoleId,
      initialFactionId: ROLES[initialRoleId].team, finalFactionId: ROLES[finalRoleId].team,
      status: isAlive(game, seat) ? "alive" : "dead",
    };
  });
  const faction = label === "🐺 Phe Ma Sói thắng!" ? "wolf" : label === "🧑‍🌾 Phe Dân làng thắng!" ? "village" : null;
  const soloRole = label === TANNER_WIN ? "tanner" : label === "🎶 Người thổi sáo thắng!" ? "piper"
    : label === "🤍 Sói trắng thắng!" ? "whitewolf" : label === "🔪 Sát nhân thắng!" ? "serialkiller" : null;
  const winners = faction ? roster.filter((p) => p.finalFactionId === faction).map((p) => p.seat)
    : soloRole ? roster.filter((p) => p.finalRoleId === soloRole
      && (soloRole === "tanner" ? game.dead[String(p.seat)] === "Bị treo cổ" : p.status === "alive")).map((p) => p.seat)
      : label === "💘 Cặp đôi thắng!" ? game.lovers ?? [] : [];
  const beats: StoryBeat[] = [{ phase: { kind: "setup", n: null }, fact: { kind: "setup", players: roster.length } }, ...(story?.beats ?? [])];
  if (published) beats.push({ phase: { kind: "finish", n: null }, fact: { kind: "victory", label } });
  return {
    ...version,
    winner: { label, reason: winnerReasons[label], faction: faction ?? (soloRole ? "solo" : null), seats: winners },
    roster,
    events: beats.map((beat, index) => ({ ...beat, id: `${version.gameNo}:${index + 1}`, sequence: index + 1 })),
    coverage: !story || story.partial ? "partial" : "complete",
    stats: { players: roster.length, eliminated: roster.filter((player) => player.status === "dead").length },
  };
}
