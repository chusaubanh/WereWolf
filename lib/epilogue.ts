import { chronicleStatistics, isLegacyRecap, isPublishedChronicle, type PublishedChronicleV1 } from "./chronicle.ts";
import type { FinishedGameSnapshot } from "./recap.ts";

type Beat = FinishedGameSnapshot["events"][number];
export type Chapter = { id: string; phase: Beat["phase"]; events: Beat[] };

export function formatEpilogueDuration(durationMs: number, language: "vi" | "en") {
  const seconds = Math.floor(durationMs / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainder = seconds % 60;
  const unit = (value: number, unit: "hour" | "minute" | "second") =>
    new Intl.NumberFormat(language, { style: "unit", unit, unitDisplay: "short" }).format(value);
  if (hours) return [unit(hours, "hour"), minutes ? unit(minutes, "minute") : ""].filter(Boolean).join(" ");
  if (minutes) return [unit(minutes, "minute"), remainder ? unit(remainder, "second") : ""].filter(Boolean).join(" ");
  return unit(remainder, "second");
}

export function epiloguePublication(value: unknown) {
  if (isPublishedChronicle(value)) return { kind: "published" as const, snapshot: value };
  if (isLegacyRecap(value)) return { kind: "legacy" as const, snapshot: value };
  return null;
}

export function storyChapters(events: readonly Beat[]): Chapter[] {
  const chapters: Chapter[] = [];
  for (const event of events) {
    const { phase } = event;
    const current = chapters.at(-1);
    if (current?.phase.kind === phase.kind && current.phase.n === phase.n) current.events.push(event);
    else chapters.push({ id: event.id, phase, events: [event] });
  }
  return chapters;
}

const priority = ["identityChange", "revive", "martyrSubstitution", "doubleVote", "vampireResolved",
  "blessed", "saved", "guarded", "biteDeferred", "hunter", "peaceful"] as const;
type HighlightKind = typeof priority[number];
export type Highlight = { id: string; kind: HighlightKind; chapterId: string; evidence: Beat[] };

function highlightKind({ fact, phase }: Beat): HighlightKind | undefined {
  switch (fact.kind) {
    case "identityChange": case "revive": case "martyrSubstitution": case "vampireResolved": return fact.kind;
    case "specialOutcome": return phase.kind === "night" ? fact.outcome : undefined;
    case "nightOutcome": return phase.kind === "night" && (fact.outcome === "guarded" || fact.outcome === "saved") ? fact.outcome : undefined;
    case "hunter": return fact.seat !== null ? "hunter" : undefined;
    case "morning": return phase.kind === "night" && fact.deaths === 0 ? "peaceful" : undefined;
    default: return undefined;
  }
}

export function buildHighlights(snapshot: PublishedChronicleV1, chapters = storyChapters(snapshot.events)): Highlight[] {
  const found: Highlight[] = [];
  for (const { id: chapterId, phase, events } of chapters) {
    const add = (kind: HighlightKind, evidence: Beat[]) => {
      found.push({ id: `${kind}:${evidence.map(({ id }) => id).join("+")}`, kind, chapterId, evidence });
    };
    for (const event of events) {
      const kind = highlightKind(event);
      if (kind) add(kind, [event]);
    }
    if (phase.kind === "day") {
      const first = events.find(({ fact }) => fact.kind === "vote" && fact.voteIndex === 1);
      const second = events.find(({ fact }) => fact.kind === "vote" && fact.voteIndex === 2);
      if (first && second && first.sequence < second.sequence) add("doubleVote", [first, second]);
    }
  }
  found.sort((a, b) => priority.indexOf(a.kind) - priority.indexOf(b.kind) || a.evidence[0].sequence - b.evidence[0].sequence);
  // One moment of each type keeps repeated quiet nights from displacing other evidence.
  const seen = new Set<HighlightKind>();
  return found.filter(({ kind }) => {
    if (seen.has(kind)) return false;
    seen.add(kind);
    return true;
  }).slice(0, 3);
}

export function epilogueModel(snapshot: PublishedChronicleV1) {
  const chapters = storyChapters(snapshot.events);
  return {
    chapters, highlights: buildHighlights(snapshot, chapters), stats: chronicleStatistics(snapshot),
    roster: [...snapshot.roster].sort((a, b) => a.seat - b.seat),
  };
}
