import { isPublishedChronicle } from "./chronicle.ts";
import { storyChapters } from "./epilogue.ts";
import type { StoryFact, FinishedGameSnapshot } from "./recap.ts";

type Event = FinishedGameSnapshot["events"][number];
type Point<T> = T & { sequence: number };
type Life = Point<{ status: "alive" | "dead"; gap: boolean }>;
type Identity = Point<Extract<StoryFact, { kind: "identityChange" }> & { gap: boolean }>;
type Timeline = { life: Life[]; identity: Identity[]; scheduled: Event[]; resolved: Event[] };

export function replayEvidence(fact: StoryFact): { kind: "target" | "outcome" | "transition" | "record"; seats: number[]; holder?: number } {
  switch (fact.kind) {
    case "nightAction": case "ultimateAction": return { kind: "target", seats: fact.seats };
    case "vote": case "hunter": return { kind: "target", seats: fact.seat === null ? [] : [fact.seat] };
    case "vampireScheduled": return { kind: "target", seats: [fact.seat] };
    case "nightOutcome": case "specialOutcome": case "immune": case "vampireResolved":
      return { kind: "outcome", seats: [fact.seat] };
    case "investigation": return { kind: "outcome", seats: [fact.seat], holder: fact.holder?.seat };
    case "knowledgeVerdict": return {
      kind: "outcome", holder: fact.holder?.seat,
      seats: "seat" in fact ? [fact.seat] : fact.check === "beholder" && fact.seerSeat !== null ? [fact.seerSeat] : [],
    };
    case "identityChange": case "death": case "revive": return { kind: "transition", seats: [fact.seat] };
    case "lovers": return { kind: "transition", seats: fact.seats ?? [] };
    case "martyrSubstitution": return { kind: "outcome", seats: [fact.condemnedSeat, fact.martyrSeat] };
    default: return { kind: "record", seats: [] };
  }
}

function observedAt<T extends { sequence: number }>(points: readonly T[], sequence: number): T | undefined {
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (points[mid].sequence <= sequence) lo = mid + 1;
    else hi = mid;
  }
  return points[lo - 1];
}

export function buildReplayModel(value: unknown) {
  if (!isPublishedChronicle(value)) return null;
  const snapshot = value;
  const roster = [...snapshot.roster].sort((a, b) => a.seat - b.seat);
  const winners = new Set(snapshot.winner.seats);
  const timeline = new Map<number, Timeline>(roster.map(({ seat }) => [seat, { life: [], identity: [], scheduled: [], resolved: [] }]));
  const relationships: Point<{ seats: [number, number] | null }>[] = [];
  const chapterBySequence = new Map<number, number>();
  const anchors = new Map(snapshot.events.map(({ id, sequence }) => [id, sequence]));
  const chapters = storyChapters(snapshot.events);
  chapters.forEach(({ events }, index) => events.forEach(({ sequence }) => chapterBySequence.set(sequence, index)));
  for (const event of snapshot.events) {
    const { fact, sequence } = event;
    if (fact.kind === "lovers") relationships.push({ sequence, seats: fact.seats });
    if (!("seat" in fact) || fact.seat === null) continue;
    const track = timeline.get(fact.seat)!;
    switch (fact.kind) {
      case "death": case "revive": {
        const status = fact.kind === "death" ? "dead" : "alive";
        const previous = track.life.at(-1);
        track.life.push({ sequence, status, gap: Boolean(previous && (previous.gap || previous.status === status)) });
        break;
      }
      case "identityChange": {
        const previous = track.identity.at(-1);
        track.identity.push({ ...fact, sequence, gap: Boolean(previous && (previous.gap ||
          previous.roleAfter !== fact.roleBefore || previous.factionAfter !== fact.factionBefore)) });
        break;
      }
      case "vampireScheduled": track.scheduled.push(event); break;
      case "vampireResolved": track.resolved.push(event); break;
    }
  }

  function projectAt(requested: number) {
    const sequence = Number.isFinite(requested) ? Math.max(1, Math.min(snapshot.events.length, Math.trunc(requested))) : 1;
    const event = snapshot.events[sequence - 1];
    const final = event.fact.kind === "victory";
    return {
      event, final, chapterIndex: chapterBySequence.get(sequence)!, focus: replayEvidence(event.fact),
      lovers: observedAt(relationships, sequence),
      seats: roster.map((player) => {
        const track = timeline.get(player.seat)!;
        return {
          seat: player.seat, name: player.displayName,
          assigned: { role: player.initialRoleId, faction: player.initialFactionId, hand: player.hand },
          life: observedAt(track.life, sequence), identity: observedAt(track.identity, sequence),
          scheduled: observedAt(track.scheduled, sequence), resolved: observedAt(track.resolved, sequence),
          result: final ? { role: player.finalRoleId, faction: player.finalFactionId, status: player.status, won: winners.has(player.seat) } : undefined,
        };
      }),
    };
  }

  return { chapters, anchors, count: snapshot.events.length, coverage: snapshot.coverageDetail, projectAt };
}

export type ReplayModel = NonNullable<ReturnType<typeof buildReplayModel>>;
export type ReplayFrame = ReturnType<ReplayModel["projectAt"]>;
