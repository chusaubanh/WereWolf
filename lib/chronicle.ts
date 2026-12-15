import { DOUBLE_FACE_RULESETS } from "./double-face.ts";
import { deathFact, type FinishedGameSnapshot, type StoryFact } from "./recap.ts";
import { MAX_PLAYERS, ROLES } from "./roles.ts";

const DIMENSIONS = ["chronology", "lifeStatus", "roleHistory", "abilityOutcomes", "votes", "timing"] as const;
type Evidence = "complete" | "partial" | "unknown" | "not-applicable";
export type ChronicleCoverage = Record<typeof DIMENSIONS[number], Evidence>;
export type ChroniclePreview = FinishedGameSnapshot & { publication: "preview" };
export type LegacyPublication = FinishedGameSnapshot & { publication: "legacy" };
export type ChronicleIdentity = { gameId: string; startedAt: number };
export type PublishedChronicleV1 = FinishedGameSnapshot & {
  schemaVersion: 1;
  publication: "published";
  gameId: string;
  startedAt: number | null;
  publishedAt: number;
  coverageDetail: ChronicleCoverage;
};

type Fields = Record<string, unknown>;
const object = (value: unknown): value is Fields => value !== null && typeof value === "object" && !Array.isArray(value);
const only = (value: Fields, keys: readonly string[]) => Object.keys(value).every((key) => keys.includes(key));
const count = (value: unknown, min = 0): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= min;
const list = (value: unknown, max: number, item: (value: unknown) => boolean): value is unknown[] =>
  Array.isArray(value) && value.length <= max && Array.from(value).every(item);
const text = (value: unknown, max: number) => typeof value === "string" && value.length <= max;
const role = (value: unknown) => typeof value === "string" && Object.hasOwn(ROLES, value);
const team = (value: unknown) => value === "village" || value === "wolf" || value === "solo";
const faction = (value: unknown) => team(value) || value === "cupid" || value === "vampire";
const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;

function factIsValid(value: unknown, seat: (value: unknown) => boolean): value is StoryFact {
  if (!object(value)) return false;
  const keys = (...keys: string[]) => only(value, ["kind", ...keys]);
  const seats = (value: unknown) => list(value, MAX_PLAYERS, seat) && new Set(value).size === value.length;
  const validHolder = (holder: unknown) => holder === undefined ||
    (object(holder) && only(holder, ["seat", "role"]) && seat(holder.seat) && role(holder.role));
  switch (value.kind) {
    case "setup": return keys("players") && count(value.players, 1) && value.players <= MAX_PLAYERS;
    case "victory": return keys("label") && text(value.label, 200);
    case "nightAction": return keys("action", "seats") && seats(value.seats) &&
      ["guard", "bite", "curse", "save", "poison", "seer", "wolfseer", "sorcerer", "fox", "medium", "serialkiller", "whitewolf", "piper"].includes(value.action as string);
    case "ultimateAction": return keys("role", "seats") && role(value.role) && seats(value.seats);
    case "ghostClue": return keys("letter") && typeof value.letter === "string" && /^\p{L}$/u.test(value.letter);
    case "nightOutcome": return keys("outcome", "seat") && seat(value.seat) && ["guarded", "saved", "converted", "elder"].includes(value.outcome as string);
    case "specialOutcome": return keys("outcome", "seat") && seat(value.seat) && (value.outcome === "blessed" || value.outcome === "biteDeferred");
    case "investigation":
      return keys("check", "seat", "matched", "holder") && seat(value.seat) && typeof value.matched === "boolean" &&
        ["seer", "isSeer", "fox", "medium"].includes(value.check as string) &&
        validHolder(value.holder);
    case "knowledgeVerdict": {
      if (!validHolder(value.holder)) return false;
      const fields = (...fields: string[]) => keys("check", "holder", ...fields);
      switch (value.check) {
        case "beholder": return fields("seerSeat") && (value.seerSeat === null || seat(value.seerSeat));
        case "insomniac": return fields("neighborAwake") && typeof value.neighborAwake === "boolean";
        case "mysticseer": return fields("seat", "observedRole") && seat(value.seat) && role(value.observedRole);
        case "auraseer": return fields("seat", "special") && seat(value.seat) && typeof value.special === "boolean";
        case "pi": return fields("seat", "hasWolf") && seat(value.seat) && typeof value.hasWolf === "boolean";
        default: return false;
      }
    }
    case "vampireScheduled": return keys("seat") && seat(value.seat);
    case "vampireResolved": return keys("seat", "outcome") && seat(value.seat) && (value.outcome === "died" || value.outcome === "noDeath");
    case "martyrSubstitution": return keys("condemnedSeat", "martyrSeat") && seat(value.condemnedSeat) &&
      seat(value.martyrSeat) && value.condemnedSeat !== value.martyrSeat;
    case "identityChange": return keys("source", "seat", "roleBefore", "roleAfter", "factionBefore", "factionAfter") && seat(value.seat) &&
      ["nightResolution", "nightStart", "dayResolution", "hunter", "override"].includes(value.source as string) &&
      role(value.roleBefore) && role(value.roleAfter) && faction(value.factionBefore) && faction(value.factionAfter) &&
      (value.roleBefore !== value.roleAfter || value.factionBefore !== value.factionAfter);
    case "lovers": return keys("seats") && (value.seats === null || (Array.isArray(value.seats) && value.seats.length === 2 && seats(value.seats)));
    case "bear": return keys("growl") && typeof value.growl === "boolean";
    case "morning": return keys("deaths") && count(value.deaths) && value.deaths <= MAX_PLAYERS;
    case "hunter": return keys("seat") && (value.seat === null || seat(value.seat));
    case "immune": return keys("seat", "role") && seat(value.seat) && (value.role === "prince" || value.role === "idiot");
    case "death": {
      if (!keys("seat", "cause") || !count(value.seat, 1) || !seat(value.seat) || typeof value.cause !== "string") return false;
      const fact = deathFact(value.seat, value.cause);
      return fact.kind === "death" && fact.cause === value.cause;
    }
    case "revive": return keys("seat") && seat(value.seat);
    case "vote": {
      if (!keys("seat", "tally", "voteIndex") || (value.seat !== null && !seat(value.seat)) ||
        (value.voteIndex !== undefined && value.voteIndex !== 1 && value.voteIndex !== 2)) return false;
      if (value.tally === undefined) return true;
      const tally = value.tally;
      return object(tally) && only(tally, ["votes", "abstentions"]) && (tally.abstentions === null || count(tally.abstentions)) &&
        object(tally.votes) && Object.entries(tally.votes).every(([key, votes]) => String(Number(key)) === key && seat(Number(key)) && count(votes));
    }
    default: return false;
  }
}

export function asLegacyPublication(recap: FinishedGameSnapshot): LegacyPublication {
  const { ruleset, gameNo, publicRevision, publishedAt, winner, roster, events, coverage, stats } = recap;
  return { ruleset, gameNo, publicRevision, publishedAt, winner, roster, events, coverage, stats, publication: "legacy" };
}

/** Called only from the authorized finish mutation, after the existing winner gate. */
export function freezeChronicle(recap: FinishedGameSnapshot, identity?: ChronicleIdentity): PublishedChronicleV1 | LegacyPublication {
  if (!identity || !count(recap.publishedAt, 1)) return asLegacyPublication(recap);
  const { gameId, startedAt } = identity;
  const snapshot: PublishedChronicleV1 = {
    ...recap, schemaVersion: 1, publication: "published", gameId, startedAt, publishedAt: recap.publishedAt,
    events: recap.events.map((event) => ({ ...event, id: `${gameId}:${event.sequence}` })),
    coverageDetail: {
      chronology: "partial", lifeStatus: "partial", roleHistory: "partial", abilityOutcomes: "partial", votes: "partial",
      timing: count(startedAt, 1) && startedAt <= recap.publishedAt ? "complete" : "unknown",
    },
  };
  if (!count(startedAt, 1)) snapshot.startedAt = null;
  return isPublishedChronicle(snapshot) ? snapshot : { ...asLegacyPublication(recap), coverage: "partial" };
}

/** Structural validation for callers already holding a server-authorized publication. */
export function isPublishedChronicle(value: unknown): value is PublishedChronicleV1 {
  if (!object(value) || !only(value, ["schemaVersion", "publication", "gameId", "gameNo", "publicRevision", "startedAt", "publishedAt",
    "ruleset", "winner", "roster", "events", "coverage", "stats", "coverageDetail"]) || value.schemaVersion !== 1 || value.publication !== "published" ||
    typeof value.gameId !== "string" || !uuid.test(value.gameId) || !count(value.gameNo, 1) || !count(value.publicRevision, 1) ||
    !count(value.publishedAt, 1) || (value.startedAt !== null && !count(value.startedAt, 1)) ||
    (value.ruleset !== undefined && !DOUBLE_FACE_RULESETS.some((rule) => rule === value.ruleset)) ||
    (value.coverage !== "complete" && value.coverage !== "partial")) return false;

  const coverage = value.coverageDetail;
  if (!object(coverage) || !only(coverage, DIMENSIONS) || !DIMENSIONS.every((key) =>
    ["complete", "partial", "unknown", "not-applicable"].includes(coverage[key] as string))) return false;
  if ((value.startedAt === null || value.startedAt > value.publishedAt) && coverage.timing !== "unknown") return false;

  return recapBodyIsValid(value, value.gameId);
}

export function isLegacyRecap(value: unknown): value is FinishedGameSnapshot {
  return object(value) && only(value, ["gameNo", "publicRevision", "publishedAt", "ruleset", "winner", "roster", "events", "coverage", "stats", "publication"]) &&
    (value.publication === undefined || value.publication === "legacy") && count(value.gameNo, 1) && count(value.publicRevision, 1) &&
    (value.publishedAt === undefined || count(value.publishedAt, 1)) &&
    (value.ruleset === undefined || DOUBLE_FACE_RULESETS.some((rule) => rule === value.ruleset)) &&
    (value.coverage === "complete" || value.coverage === "partial") && recapBodyIsValid(value, String(value.gameNo));
}

function recapBodyIsValid(value: Fields, namespace: string): boolean {
  const roster = value.roster;
  const seatIds = new Set<number>();
  let dead = 0;
  if (!list(roster, MAX_PLAYERS, (player) => {
    if (!object(player) || !only(player, ["seat", "displayName", "initialRoleId", "finalRoleId", "hand", "initialFactionId", "finalFactionId", "status"]) ||
      !count(player.seat, 1) || player.seat > MAX_PLAYERS || seatIds.has(player.seat) || !text(player.displayName, 80) ||
      !role(player.initialRoleId) || !role(player.finalRoleId) || !team(player.initialFactionId) || !faction(player.finalFactionId) ||
      (player.status !== "alive" && player.status !== "dead")) return false;
    if (value.ruleset === undefined ? player.hand !== undefined : !list(player.hand, 2, role) || player.hand.length !== 2) return false;
    seatIds.add(player.seat);
    if (player.status === "dead") dead++;
    return true;
  }) || !roster.length) return false;

  const seat = (value: unknown) => count(value, 1) && seatIds.has(value);
  const winner = value.winner;
  if (!object(winner) || !only(winner, ["label", "reason", "faction", "seats"]) || !text(winner.label, 200) ||
    (winner.reason !== undefined && !text(winner.reason, 200)) || (winner.faction !== null && !faction(winner.faction)) ||
    !list(winner.seats, MAX_PLAYERS, seat) || new Set(winner.seats).size !== winner.seats.length) return false;
  const stats = value.stats;
  if (!object(stats) || !only(stats, ["players", "eliminated"]) || stats.players !== roster.length || stats.eliminated !== dead) return false;

  const events = value.events;
  if (!Array.isArray(events) || events.length < 2 || events.length > 10_000) return false;
  let phaseOrder = 0;
  for (const [index, event] of events.entries()) {
    if (!object(event) || !only(event, ["id", "sequence", "phase", "fact"]) || event.sequence !== index + 1 ||
      event.id !== `${namespace}:${event.sequence}` || !factIsValid(event.fact, seat)) return false;
    const phase = event.phase;
    if (!object(phase) || !only(phase, ["kind", "n"])) return false;
    if (index === 0) {
      if (phase.kind !== "setup" || phase.n !== null || event.fact.kind !== "setup" || event.fact.players !== roster.length) return false;
      continue;
    }
    if (index === events.length - 1) return phase.kind === "finish" && phase.n === null && event.fact.kind === "victory" && event.fact.label === winner.label;
    if (event.fact.kind === "setup" || event.fact.kind === "victory" || (phase.kind !== "night" && phase.kind !== "day") || !count(phase.n, 1)) return false;
    if ((event.fact.kind === "knowledgeVerdict" || event.fact.kind === "vampireScheduled") && phase.kind !== "night") return false;
    if ((event.fact.kind === "vampireResolved" || event.fact.kind === "martyrSubstitution") && phase.kind !== "day") return false;
    const order = phase.n * 2 + Number(phase.kind === "day");
    if (!Number.isSafeInteger(order) || order < phaseOrder) return false;
    phaseOrder = order;
  }
  return false;
}

export function chronicleStatistics(chronicle: PublishedChronicleV1) {
  const { events, roster, startedAt, publishedAt, coverageDetail } = chronicle;
  const deaths = events.flatMap(({ fact }) => fact.kind === "death" ? [fact.seat] : []);
  const revivals = events.filter(({ fact }) => fact.kind === "revive").length;
  const observedNights = new Set(events.filter(({ phase, fact }) => phase.kind === "night" && fact.kind === "morning").map(({ phase }) => phase.n));
  const observedVotes = events.filter(({ fact }) => fact.kind === "vote").length;
  const observed = (count: number, coverage: Evidence) => ({ count, complete: coverage === "complete" });
  const finalDead = roster.filter(({ status }) => status === "dead").length;
  return {
    players: roster.length, finalDead, alive: roster.length - finalDead,
    deaths: observed(deaths.length, coverageDetail.lifeStatus),
    distinctDead: observed(new Set(deaths).size, coverageDetail.lifeStatus),
    revivals: observed(revivals, coverageDetail.lifeStatus),
    completedNights: observed(observedNights.size, coverageDetail.chronology),
    votes: observed(observedVotes, coverageDetail.votes),
    durationMs: coverageDetail.timing === "complete" && startedAt !== null && startedAt <= publishedAt ? publishedAt - startedAt : null,
  };
}
