import { chronicleStatistics, isPublishedChronicle, type PublishedChronicleV1 } from "../chronicle.ts";

export const archiveVersion = 1;
export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;
export const MAX_SNAPSHOT_BYTES = 8 * 1024 * 1024;
export const MAX_BACKUP_ENTRIES = 200;
const MAX_NODES = 1_000_000;
const MAX_DEPTH = 24;
const FORMAT = "werewolf-chronicle-backup";
const forbidden = new Set(["__proto__", "constructor", "prototype"]);
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const encoder = new TextEncoder();
export const jsonBytes = (text: string) => encoder.encode(text).byteLength;

export type NameMode = "seat-only" | "keep-names";
export type Source = "saved-from-game" | "imported-unverified";
export type BackupEntry = { title: string | null; favorite: boolean; nameMode: NameMode; snapshot: PublishedChronicleV1 };
export type Entry = Omit<BackupEntry, "snapshot"> & {
  archiveVersion: 1; id: string; gameId: string; publicRevision: number; source: Source; savedAt: number; updatedAt: number;
  summary: ReturnType<typeof summarize>;
};
export type LocalGame = { entry: Entry; snapshot: PublishedChronicleV1 };
export type ImportStatus = "new" | "duplicate" | "conflict";
export class ArchiveError extends Error {
  readonly code: "invalid" | "version" | "limit" | "unavailable" | "blocked" | "corrupt" | "stale";
  constructor(code: ArchiveError["code"]) {
    super(code);
    this.code = code;
  }
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
}
function exact(value: Record<string, unknown>, keys: readonly string[]) {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}
const date = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0 && Number(value) <= 8_640_000_000_000_000;
export const isArchiveId = (value: unknown): value is string => typeof value === "string" && uuid.test(value);
export function normalizeTitle(title: string): string | null {
  const trimmed = title.trim();
  if (Array.from(trimmed).length > 100) throw new ArchiveError("invalid");
  return trimmed || null;
}
const titleIsValid = (value: unknown) => value === null || (typeof value === "string" && value.length <= 200 && value === value.trim() && !!value && Array.from(value).length <= 100);
const mode = (value: unknown): value is NameMode => value === "seat-only" || value === "keep-names";

function bounded(root: unknown) {
  const stack: [unknown, number][] = [[root, 0]];
  let remaining = MAX_NODES;
  while (stack.length) {
    const [value, depth] = stack.pop()!;
    if (depth > MAX_DEPTH || --remaining < 0) throw new ArchiveError("limit");
    if (value === null || typeof value !== "object") continue;
    if (Array.isArray(value)) {
      if (value.length > remaining - stack.length) throw new ArchiveError("limit");
      for (const child of value) stack.push([child, depth + 1]);
    } else {
      if (!object(value)) throw new ArchiveError("invalid");
      for (const key of Object.keys(value)) {
        if (forbidden.has(key)) throw new ArchiveError("invalid");
        if (stack.length >= remaining) throw new ArchiveError("limit");
        stack.push([value[key], depth + 1]);
      }
    }
  }
}

export function validateSnapshot(value: unknown): PublishedChronicleV1 {
  if (!isPublishedChronicle(value) || !date(value.publishedAt) || (value.startedAt !== null && !date(value.startedAt))) throw new ArchiveError("invalid");
  if (jsonBytes(JSON.stringify(value)) > MAX_SNAPSHOT_BYTES) throw new ArchiveError("limit");
  return value;
}
export function redact(snapshot: PublishedChronicleV1): PublishedChronicleV1 {
  return { ...snapshot, roster: snapshot.roster.map((player) => ({ ...player, displayName: "" })) };
}
export function samePublication(first: PublishedChronicleV1, second: PublishedChronicleV1) {
  if (first.gameId !== second.gameId || first.publicRevision !== second.publicRevision) return false;
  const ordered = (_key: string, value: unknown) => object(value)
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]])) : value;
  return JSON.stringify(redact(first), ordered) === JSON.stringify(redact(second), ordered);
}
export function summarize(snapshot: PublishedChronicleV1) {
  const stats = chronicleStatistics(snapshot);
  return {
    gameNo: snapshot.gameNo, publishedAt: snapshot.publishedAt, winner: snapshot.winner.faction, winnerLabel: snapshot.winner.label,
    players: stats.players, nights: stats.completedNights, durationMs: stats.durationMs,
    ruleset: snapshot.ruleset ?? null, names: snapshot.roster.map(({ displayName }) => displayName).filter(Boolean),
    bytes: jsonBytes(JSON.stringify(snapshot)),
  };
}

export function makeLocalGame(input: BackupEntry, source: Source, id: string, now: number): LocalGame {
  const original = validateSnapshot(input.snapshot);
  const snapshot = structuredClone(input.nameMode === "seat-only" ? redact(original) : original);
  const { title, favorite, nameMode } = input;
  return {
    snapshot,
    entry: { archiveVersion, id, gameId: snapshot.gameId, publicRevision: snapshot.publicRevision, source,
      savedAt: now, updatedAt: now, title, favorite, nameMode, summary: summarize(snapshot) },
  };
}

export function validEntry(value: unknown): value is Entry {
  if (!object(value) || !exact(value, ["archiveVersion", "id", "gameId", "publicRevision", "source", "savedAt", "updatedAt", "title", "favorite", "nameMode", "summary"]) ||
    value.archiveVersion !== archiveVersion || !isArchiveId(value.id) || !isArchiveId(value.gameId) || !date(value.savedAt) || !date(value.updatedAt) ||
    !Number.isSafeInteger(value.publicRevision) || Number(value.publicRevision) < 1 ||
    (value.source !== "saved-from-game" && value.source !== "imported-unverified") ||
    !titleIsValid(value.title) || typeof value.favorite !== "boolean" || !mode(value.nameMode)) return false;
  const s = value.summary;
  return object(s) && exact(s, ["gameNo", "publishedAt", "winner", "winnerLabel", "players", "nights", "durationMs", "ruleset", "names", "bytes"]) &&
    date(s.publishedAt) && Number.isSafeInteger(s.gameNo) && Number(s.gameNo) > 0 && Number.isSafeInteger(s.players) && Number(s.players) >= 1 && Number(s.players) <= 20 &&
    (s.winner === null || ["village", "wolf", "solo", "cupid", "vampire"].some((f) => f === s.winner)) &&
    (s.ruleset === null || s.ruleset === "double-public-role" || s.ruleset === "double-secret-roles") &&
    (s.durationMs === null || (Number.isSafeInteger(s.durationMs) && Number(s.durationMs) >= 0)) &&
    typeof s.winnerLabel === "string" && s.winnerLabel.length <= 200 &&
    Number.isSafeInteger(s.bytes) && Number(s.bytes) > 0 && Number(s.bytes) <= MAX_SNAPSHOT_BYTES &&
    Array.isArray(s.names) && s.names.length <= 20 && s.names.every((n) => typeof n === "string" && n.length <= 80) &&
    (value.nameMode !== "seat-only" || s.names.length === 0) &&
    object(s.nights) && exact(s.nights, ["count", "complete"]) && Number.isSafeInteger(s.nights.count) &&
    Number(s.nights.count) >= 0 && Number(s.nights.count) <= 10_000 && typeof s.nights.complete === "boolean";
}

export function readLocalGame(metadata: unknown, payload: unknown): LocalGame {
  if (!validEntry(metadata)) throw new ArchiveError("corrupt");
  try {
    const snapshot = validateSnapshot(payload);
    if (snapshot.gameId !== metadata.gameId || snapshot.publicRevision !== metadata.publicRevision ||
      (metadata.nameMode === "seat-only" && snapshot.roster.some((player) => player.displayName !== "")) ||
      JSON.stringify(summarize(snapshot)) !== JSON.stringify(metadata.summary)) throw new ArchiveError("corrupt");
    return { entry: metadata, snapshot };
  } catch {
    throw new ArchiveError("corrupt");
  }
}

export function parseBackup(text: string): { entries: BackupEntry[]; invalid: number } {
  if (jsonBytes(text) > MAX_BACKUP_BYTES) throw new ArchiveError("limit");
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new ArchiveError("invalid"); }
  if (!object(value) || !exact(value, ["format", "backupVersion", "exportedAt", "entries"]) ||
    value.format !== FORMAT || !date(value.exportedAt) || !Array.isArray(value.entries)) throw new ArchiveError("invalid");
  if (value.backupVersion !== 1) throw new ArchiveError("version");
  if (value.entries.length > MAX_BACKUP_ENTRIES) throw new ArchiveError("limit");
  bounded(value);
  const entries: BackupEntry[] = [];
  for (const item of value.entries) {
    if (!object(item) || !exact(item, ["title", "favorite", "nameMode", "snapshot"]) ||
      !titleIsValid(item.title) || typeof item.favorite !== "boolean" || !mode(item.nameMode)) continue;
    try {
      const snapshot = validateSnapshot(item.snapshot);
      if (item.nameMode === "seat-only" && snapshot.roster.some(({ displayName }) => displayName)) continue;
      entries.push({ title: item.title as string | null, favorite: item.favorite, nameMode: item.nameMode, snapshot });
    } catch (error) {
      if (!(error instanceof ArchiveError)) throw error;
      if (error.code === "limit") throw error;
    }
  }
  return { entries, invalid: value.entries.length - entries.length };
}

export function makeBackup(entries: BackupEntry[], exportedAt: number) {
  if (!entries.length) throw new ArchiveError("invalid");
  if (entries.length > MAX_BACKUP_ENTRIES) throw new ArchiveError("limit");
  const backup = { format: FORMAT, backupVersion: 1, exportedAt, entries };
  bounded(backup);
  const text = JSON.stringify(backup);
  if (jsonBytes(text) > MAX_BACKUP_BYTES) throw new ArchiveError("limit");
  return text;
}
