import {
  ArchiveError, archiveVersion, isArchiveId, jsonBytes, makeBackup, makeLocalGame, MAX_BACKUP_BYTES, MAX_BACKUP_ENTRIES,
  normalizeTitle, readLocalGame, redact, samePublication, validEntry,
  type BackupEntry, type Entry, type ImportStatus, type LocalGame, type NameMode,
} from "./contract.ts";
import type { PublishedChronicleV1 } from "../chronicle.ts";

const DB = "werewolf-archive";
const stores = ["entries", "snapshots", "settings"];
let opening: Promise<IDBDatabase> | undefined;

function open() {
  if (opening) return opening;
  if (typeof indexedDB === "undefined") return Promise.reject(new ArchiveError("unavailable"));
  const pending = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, archiveVersion);
    let blocked = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      const entries = db.createObjectStore("entries", { keyPath: "id" });
      entries.createIndex("gameId", "gameId", { unique: true });
      db.createObjectStore("snapshots");
      db.createObjectStore("settings");
    };
    request.onblocked = () => { blocked = true; reject(new ArchiveError("blocked")); };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      const reset = () => { db.close(); if (opening === pending) opening = undefined; };
      db.onversionchange = reset;
      db.onclose = reset;
      resolve(db);
    };
  });
  opening = pending;
  void pending.catch(() => { if (opening === pending) opening = undefined; });
  return pending;
}

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transaction<T>(names: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T>) {
  const db = await open();
  const tx = db.transaction(names, mode);
  const complete = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new DOMException("Archive transaction aborted", "AbortError"));
  });
  void complete.catch(() => {});
  try {
    const value = await work(tx);
    await complete;
    return value;
  } catch (error) {
    try { tx.abort(); } catch { /* The browser may have aborted it already. */ }
    await complete.catch(() => {});
    throw error;
  }
}

function changed() {
  window.dispatchEvent(new Event(DB));
  try {
    const channel = new BroadcastChannel(DB);
    channel.postMessage("updated");
    channel.close();
  } catch { /* Focus also refreshes the library. */ }
}

export function watchArchive(callback: () => void) {
  window.addEventListener(DB, callback);
  window.addEventListener("focus", callback);
  const visible = () => { if (!document.hidden) callback(); };
  document.addEventListener("visibilitychange", visible);
  let channel: BroadcastChannel | undefined;
  try {
    channel = new BroadcastChannel(DB);
    channel.onmessage = (event) => { if (event.data === "updated") callback(); };
  } catch { /* Older browsers refresh on focus. */ }
  return () => {
    channel?.close();
    window.removeEventListener(DB, callback);
    window.removeEventListener("focus", callback);
    document.removeEventListener("visibilitychange", visible);
  };
}

export function listArchive() {
  return transaction(["entries"], "readonly", async (tx) => {
    const store = tx.objectStore("entries");
    const [keys, rows] = await Promise.all([result(store.getAllKeys()), result(store.getAll())]);
    const entries: Entry[] = [];
    const damaged: IDBValidKey[] = [];
    rows.forEach((row, index) => {
      if (validEntry(row) && row.id === keys[index]) entries.push(row);
      else damaged.push(keys[index]);
    });
    return { entries, damaged };
  });
}

async function readPair(tx: IDBTransaction, entry: unknown, id: IDBValidKey) {
  const payload = await result(tx.objectStore("snapshots").get(id));
  if (!validEntry(entry) || entry.id !== id) throw new ArchiveError("corrupt");
  return readLocalGame(entry, payload);
}

export async function readArchive(id: string) {
  if (!isArchiveId(id)) return null;
  return transaction(["entries", "snapshots"], "readonly", async (tx) => {
    const entry: unknown = await result(tx.objectStore("entries").get(id));
    return entry === undefined ? null : readPair(tx, entry, id);
  });
}

export function findSavedArchive(snapshot: PublishedChronicleV1) {
  return transaction(["entries", "snapshots"], "readonly", async (tx) => {
    const entries = tx.objectStore("entries");
    const key = await result(entries.index("gameId").getKey(snapshot.gameId));
    if (!isArchiveId(key)) return null;
    const existing = await readPair(tx, await result(entries.get(key)), key);
    return samePublication(existing.snapshot, snapshot) ? existing.entry.id : null;
  });
}

async function classify(tx: IDBTransaction, candidate: LocalGame): Promise<{ status: ImportStatus; id: string }> {
  const entries = tx.objectStore("entries");
  const key = await result(entries.index("gameId").getKey(candidate.entry.gameId));
  if (key === undefined) return { status: "new", id: candidate.entry.id };
  if (!isArchiveId(key)) throw new ArchiveError("corrupt");
  const existing = await readPair(tx, await result(entries.get(key)), key);
  return { status: samePublication(existing.snapshot, candidate.snapshot) ? "duplicate" : "conflict", id: key };
}

function insert(tx: IDBTransaction, candidate: LocalGame) {
  return Promise.all([
    result(tx.objectStore("entries").add(candidate.entry)),
    result(tx.objectStore("snapshots").add(candidate.snapshot, candidate.entry.id)),
  ]);
}

export async function saveArchive(snapshot: PublishedChronicleV1, nameMode: NameMode) {
  const candidate = makeLocalGame({ snapshot, nameMode, title: null, favorite: false }, "saved-from-game", crypto.randomUUID(), Date.now());
  const action = await transaction(stores, "readwrite", async (tx) => {
    const decision = await classify(tx, candidate);
    if (decision.status === "new") await insert(tx, candidate);
    return decision;
  });
  if (action.status === "new") changed();
  return action;
}

export function prepareImport(entries: BackupEntry[], nameMode: NameMode) {
  return entries.map((entry) => makeLocalGame({
    ...entry, nameMode: nameMode === "seat-only" ? nameMode : entry.nameMode,
  }, "imported-unverified", crypto.randomUUID(), Date.now()));
}

async function generation(tx: IDBTransaction) {
  const value: unknown = await result(tx.objectStore("settings").get("generation"));
  if (value === undefined) return 0;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new ArchiveError("corrupt");
  return value;
}

export function previewImport(candidates: LocalGame[]) {
  return transaction(stores, "readonly", async (tx) => {
    const revision = await generation(tx);
    const batch = new Map<string, LocalGame>();
    const decisions: ImportStatus[] = [];
    for (const candidate of candidates) {
      const earlier = batch.get(candidate.entry.gameId);
      const status = earlier
        ? samePublication(earlier.snapshot, candidate.snapshot) ? "duplicate" : "conflict"
        : (await classify(tx, candidate)).status;
      if (status === "new") batch.set(candidate.entry.gameId, candidate);
      decisions.push(status);
    }
    return { revision, decisions };
  });
}

export async function commitImport(candidates: LocalGame[], revision: number) {
  const counts = await transaction(stores, "readwrite", async (tx) => {
    if (await generation(tx) !== revision) throw new ArchiveError("stale");
    const counts = { new: 0, duplicate: 0, conflict: 0 };
    for (const candidate of candidates) {
      const decision = await classify(tx, candidate);
      if (decision.status === "new") await insert(tx, candidate);
      counts[decision.status]++;
    }
    return counts;
  });
  if (counts.new) changed();
  return counts;
}

export async function updateEntry(id: string, patch: { title: string } | { favorite: boolean }) {
  await transaction(["entries"], "readwrite", async (tx) => {
    const store = tx.objectStore("entries");
    const entry = await result(store.get(id));
    if (entry === undefined) throw new ArchiveError("stale");
    if (!validEntry(entry) || entry.id !== id) throw new ArchiveError("corrupt");
    const fields = "title" in patch ? { title: normalizeTitle(patch.title) } : patch;
    await result(store.put({ ...entry, ...fields, updatedAt: Date.now() }));
  });
  changed();
}

export async function removeArchive(id?: IDBValidKey) {
  await transaction(stores, "readwrite", async (tx) => {
    const entries = tx.objectStore("entries");
    const snapshots = tx.objectStore("snapshots");
    if (id !== undefined) {
      await Promise.all([result(entries.delete(id)), result(snapshots.delete(id))]);
    } else {
      const revision = await generation(tx);
      await Promise.all([
        result(entries.clear()), result(snapshots.clear()),
        result(tx.objectStore("settings").put(revision + 1, "generation")),
      ]);
    }
  });
  changed();
}

export function inspectArchiveBackup(id?: string) {
  return transaction(["entries", "snapshots"], "readonly", async (tx) => {
    const entries = tx.objectStore("entries");
    const keys = id === undefined ? await result(entries.getAllKeys()) : [id];
    if (keys.length > MAX_BACKUP_ENTRIES) throw new ArchiveError("limit");
    const ids: string[] = [];
    let damaged = 0;
    for (const key of keys) {
      try {
        const game = await readPair(tx, await result(entries.get(key)), key);
        ids.push(game.entry.id);
      } catch (error) {
        if (!(error instanceof ArchiveError) || error.code !== "corrupt") throw error;
        damaged++;
      }
    }
    return { ids, damaged };
  });
}

export async function backupArchive(ids: string[] | undefined, names: boolean, titles: boolean) {
  const rows = await transaction(["entries", "snapshots"], "readonly", async (tx) => {
    const entries = tx.objectStore("entries");
    const keys = ids ?? await result(entries.getAllKeys());
    if (keys.length > MAX_BACKUP_ENTRIES) throw new ArchiveError("limit");
    const payloads: BackupEntry[] = [];
    let bytes = 0;
    for (const key of keys) {
      const { entry, snapshot } = await readPair(tx, await result(entries.get(key)), key);
      const keep = names && entry.nameMode === "keep-names";
      const payload: BackupEntry = { title: titles ? entry.title : null, favorite: entry.favorite,
        nameMode: keep ? "keep-names" : "seat-only", snapshot: keep ? snapshot : redact(snapshot) };
      bytes += jsonBytes(JSON.stringify(payload));
      if (bytes > MAX_BACKUP_BYTES) throw new ArchiveError("limit");
      payloads.push(payload);
    }
    return payloads;
  });
  return makeBackup(rows, Date.now());
}
