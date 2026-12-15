# SPEC-14D — WereWolf Chronicles: The Forgotten Tales

**Status:** PROPOSED · **Baseline:** `ad3a002` (SPEC-14C polish, 15/12/2026) · **Scope:** Local Archive, no accounts, no cloud history.\
**Dependencies:** SPEC-06, 11, 12, 14A, 14B, 14C; `Spec/spec-14a-data-contract.md`; `Spec/fixtures/chronicle-v1-handoff.json`.\
**Release gate:** 14A Redis mixed-version/rollback and other existing gates remain independent. Design Freeze applies to 10A/B, 12, 14B/C. Do not deploy production without approval.

## 1. Product goal and audit

Every completed game should remain available on the device if the user explicitly saves it. Reopen the same Epilogue, Story, Highlights and Replay after rematch or reload, without a room, account, cloud database, or network request to recover history. A local copy is not permanent cloud storage. Clearing site data, private browsing, browser eviction, switching profiles/origins or device loss can remove access. Backup is the user's portable safety net.

Verified in source `ad3a002`:
- `lib/chronicle.ts`: `PublishedChronicleV1`, `isPublishedChronicle`, `chronicleStatistics`; strict structural validator, 2–10,000 events, max player count from ROLES/MAX_PLAYERS, sequential IDs and allowlisted fields. Validator checks structure, not authenticity or authorization.
- Data contract: only server-authorized `finished` with published V1 is eligible for Archive. `finishReview`, legacy recap (including fallback), and invalid/unknown versions are ineligible. Imported valid V1 is a separate explicitly unverified local copy. Never promote legacy to V1 or generate fake game IDs. 10 eligible + 1 legacy fixture in handoff.
- `components/FinishedGame.tsx` lazy-loads Epilogue, separates preview and legacy; `components/chronicle/Epilogue.tsx` already renders Replay and supports Shared mode. `archived` prop currently means a snapshot pinned after rematch; its message is “Phòng đã chuyển sang ván mới” and return action targets the current room. It is NOT persistent archive mode. Introduce an explicit viewer context rather than reusing this boolean for saved history.
- `app/host/[code]/page.tsx` and `app/p/[code]/page.tsx` own current/pinned results. `components/SiteNav.tsx`, `lib/site.ts`, `app/play/page.tsx` are navigation integration candidates. Do not introduce history reads into room polling.
- No existing IndexedDB archive module located; existing localStorage/sessionStorage helpers hold session information and are out of scope. Do not reuse session token keys for archive.
- Baseline `npm test` exited 0 on current source, twelve script suites. Source audit only; no independent build/E2E in this planning pass.

## 2. Scope and priorities

P0: explicit save, IndexedDB repository, immutable snapshot + metadata, local library, reopen Epilogue/Replay, remove one/all, safe backup import/export, offline/error handling, privacy, versioning, test coverage. P1: title, favorites, search/filter/sort, optional names removal, storage summary. All are intended in 14D, but P0 correctness precedes polish. No new account, server endpoint, cloud sync, spectator room, public permalink, automatic save of preview or every game, public share image (14E), analytics of personal content, service worker/PWA overhaul, scoring leaderboards or Role Engine changes. No new heavy dependency unless justified.

## 3. UX — The Forgotten Tales

### 3.1 Save from a completed game

Expose “Lưu ván chơi” from personal Epilogue for authorized host AND seated participant, including pinned result after rematch while it is still available. Do not show save action in host preview, legacy, Shared TV presentation or archive viewer (already saved). For legacy: short explanation that it lacks supported archive data. For a fresh authorized snapshot capture the exact publication at click time (identity + immutable copy); never read current room again after asynchronous prompts, so rematch cannot substitute another game.

On first save, concise privacy notice: saved result contains previously hidden roles, history, and potentially player display names. Shared device users may see it. Default save mode uses seat labels only (name redaction), optional explicit keep names. Confirm save; no account and no automatic remote transfer. Save completion requires transaction `complete` rather than request success. Show “Đã lưu trên thiết bị” only after commit, with link to library. While pending avoid double submit. On failure show retry/space advice; rematch stays usable. If already saved show saved state, open entry rather than overwrite. No blocking animation. No automatic saving of later games. Optional first-save prompt may be skipped, never force save before rematch.

### 3.2 Archive route

Proposed route `/archive` for the library, plus `/archive/[id]` only if static/export and router constraints allow; prefer `/archive?game=<local-id>` or client view state if simpler (support Back/Forward/reload without server lookup). `gameId` or archive ID in URL is a local selection key, not a capability/public link. No names or room tokens in URL. Use `noindex` for local library route, never serialize data into SSR/metadata/OG. Static shell can render empty/loading until hydration. Provide discoverable entry in `/play` and one unobtrusive existing nav link where appropriate; no homepage redesign. No archive nav inside active night actions. Keep `/roles` and existing routes intact.

Visual style: editorial book/library, Gothic Medieval Woodcut, existing color/type tokens, existing role/faction icons and artwork. Desktop use responsive grid 2–3 columns with compact list option if useful, mobile one-column list, no wall of decorative artwork. Header “Biên niên sử / The Forgotten Tales”, note local-only and backup. Search titles and optional saved names locally; winner filter (village, wolf, solo/other, unknown/no winner) uses actual faction and winner seats; ruleset filter uses known ruleset only, no inference of Classic vs Expanded when absent. Sort recent published date (default), saved date, title, favorites. Stable tie-breaker archive key. Cards: title, publication date in locale/timezone, faction/winner, seat count, observed completed nights (with coverage), duration only if known, favorite, imported badge, open results and replay. No fake title implied as event: default neutral “Ván #N · date”; user may edit metadata title. Empty state distinguishes empty archive, filters no match, unavailable storage and loading. Clear filters, go play or import. Limit rows via pagination (e.g. 20), only load full snapshot when opening/exporting. Keep filters, scroll, focus on Back.

### 3.3 Read-only viewer context

Reuse FinishedGame/Epilogue/Replay via discriminated context: live-published (room controls via existing children), pinned-previous (return to current game), local-archive (return to library; no game/host controls). Keep existing pinned path behavior. Local view cannot start rematch, join old room, query old code, post mutations, refresh live room or display tokens. “Chơi ván mới” optional navigation to `/play`, clearly distinct from rematch. Direct Replay entry can choose initial tab; use supported component prop rather than duplicate renderer; retain state within view, cancel timers on unmount. Shared mode hides names by default and no save/delete/edit/import controls on projection. If active entry removed elsewhere show notice and return to library; define safe read-only pinned behavior only if explicitly chosen, no silent re-save.

### 3.4 Metadata and management

Title 1–100 Unicode code points after trimming, empty resets to default; display plain text. Favorite boolean; timestamps for created/saved and metadata edits are local device time, distinct from publishedAt. Rename/favorite do not change snapshot, gameId, outcome or publicRevision. Delete one with clear confirmation, delete all with deliberate confirmation; no deletion of room, decks, credentials, app settings, other site data. Summary count and approximate JSON payload bytes (not total IndexedDB disk use). Browser storage estimate, if supported, is origin-wide and must be labeled as such. Suggest backup before deletion; no automatic eviction of older user saves. No archive data in telemetry; optional technical error codes only if existing allowlist supports.

## 4. Data and storage architecture

### 4.1 Separation of contracts

Chronicle V1 stays unchanged. Local schema and backup schema version independently. Suggested TypeScript (adapt names to conventions, document exact contract):

```ts
type ArchiveSource = 'saved-from-game' | 'imported-unverified';
type ArchiveEntryV1 = {
  archiveVersion: 1;
  id: string; // local opaque UUID, generated on device
  gameId: string; // copied, never a lookup permission
  publicRevision: number;
  source: ArchiveSource;
  savedAt: number;
  updatedAt: number;
  title: string | null;
  favorite: boolean;
  nameMode: 'seat-only' | 'keep-names';
  snapshot: PublishedChronicleV1;
};
```

Use separate lightweight index/summary store or a small metadata+summary record and separate payload store keyed by id. Derive summary from validated snapshot (not file-provided summary); use `chronicleStatistics` for metrics. Store raw snapshot only (or validated clone with explicit name redaction), never derived replay index, artwork binary, raw room/game state, host/seat tokens, recovery code, request receipts, join URL, IP, logs, arbitrary extras. Store snapshot immutable; if name redaction chosen, replace roster displayName with deterministic neutral seat labels/empty string per valid UI behavior, revalidate clone; keep evidence, IDs, role order and other fields unchanged. Check all free-text fields (`winner.label`, `reason`, title) for names/PII risks; seat-only is name minimization, not proof of anonymity. Do not rewrite gameplay facts to promise anonymity. Disclose that titles/other fields may contain personal information. Never use unsafe HTML, CSS/URL interpolation or user-controlled resource paths.

### 4.2 Identity and duplicates

One logical published game identified by `gameId`, not `gameNo` or room code. Local `id` is separate, never imported as authority. Compare publication revision and canonical content after validation, stable key ordering (arrays remain ordered); use a bounded deterministic equality/hash only for deduplication, not signatures. Redaction difference is metadata/privacy variant; compare a canonical seat-only representation for content compatibility, and consider name-bearing variant separately. Identical save/import -> skip, no duplicate, preserve local title/favorite; compatible seat-only vs named -> keep existing privacy preference, no silent name restoration, explicit user choice if replacement allowed. Same gameId but different revision or inconsistent facts -> conflict, never silently overwrite. For V1 expected frozen publication, default skip conflicting import with report; allow separately saved local copy only with explicit user choice if product needs it, clearly labeled and new local id, do not promote imported source. Simpler baseline: reject conflicts and keep existing; document how to export existing before delete/reimport. A direct server save matching an imported copy does not silently upgrade provenance; explicit replacement of the exact validated direct snapshot permitted with confirmation. Multiple tabs must enforce dedup via unique index or transaction serialization (choose one-entry-per-gameId baseline). Test race import/save/metadata edits/delete. No last-write-wins on snapshots.

### 4.3 IndexedDB

Proposed database `werewolf-archive`, version 1. Stores `entries` (metadata + derived summary, keyPath id, unique gameId index, publishedAt/savedAt index) and `snapshots` (payload key id). Single readwrite transaction over both for save/import/delete. `oncomplete`/`onabort` define result; never announce optimistic success. Read metadata only for library. Validate again on open and export to handle corruption/old writer; entry/snapshot mismatched identity fail closed, show recoverable error, allow delete, do not render or export invalid data. Do not automatically erase damaged rows. Avoid calling async external work inside active IDB transactions (e.g., digest, file parse); prepare validated data before transaction, recheck dedup in transaction. Open once per client context, close on versionchange, surface blocked upgrades, retry after other tab closes. Handle AbortError, QuotaExceededError, SecurityError, VersionError and unavailable IndexedDB. No fallback to localStorage or hidden server upload. No reliance on persisted storage permission; optional request only with user action and honest result. Use BroadcastChannel when available to invalidate metadata after committed operations, with focus/visibility reload fallback; messages carry no snapshot/names. Re-read actual store before writes. Cancel/ignore stale results after unmount and prevent resurrection after delete-all by serialized operations/generation guard. Do not force close other tabs or purge unknown DB.

Future archiveVersion/backupVersion: versioned readers; explicit bounded migrations, preserve originals on failure, never clear database as recovery. Unsupported newer schema show update required; do not downcast/strip unknown facts. Keep strict V1 validator; if future fact additions require adapter, implement in separate agreed migration. `isPublishedChronicle` alone cannot tell whether JSON is server-originated. Keep provenance in trusted runtime write path and explicit import path; local database can be edited by device owner, no claim of cryptographic certification even for locally saved-from-game records.

### 4.4 Suggested modules

`lib/archive/types.ts`, `validation.ts`, `privacy.ts`, `repository.ts` (IDB adapter), `backup.ts` (pure parse/validate/export), `library.ts` (summary/filter/sort), `components/chronicle/archive/ArchiveLibrary.tsx`, `ArchiveSave.tsx`, `ArchiveViewer.tsx`, `ArchiveImport.tsx`, `app/archive/page.tsx`. Names are guidance, not rigid. Keep storage dependencies lazy/client-only; do not inflate gameplay initial bundle. Preserve existing finished UI through minimal adapter. Do not put IDB operations into Room API or host page.

## 5. Backup & Restore — JSON local only

### 5.1 Portable format

```
{ "format": "werewolf-chronicle-backup", "backupVersion": 1,
  "exportedAt": 1790000000000,
  "entries": [ { "title": null, "favorite": false, "nameMode": "seat-only",
                 "snapshot": { ... valid PublishedChronicleV1 ... } } ] }
```

The ellipsis is illustrative, not valid JSON fixture. Export one or all entries from valid local records. All imports are `imported-unverified` irrespective of claimed fields, no trusted original provenance, local ID, room code or credentials. Recompute summaries, savedAt and local ID; export preserves snapshot time, version and metadata if chosen. Export redacts roster names by default, with explicit opt-in to include saved names, even for named archive. Warn that JSON contains game details and is not encrypted. Custom title also optional in shareable backup if it contains names. Use file download Blob URL, revoke after safe download scheduling; fallback visible failure. Do not upload to external service or log contents. Filename safe fixed pattern, no raw name/path. 14E social image and public sharing remain separate.

### 5.2 Import untrusted file

File picker user action, JSON only (extension/MIME advisory, not trust). Check size before reading; parse bounded input, require exact envelope version/allowlist, limit number of entries, per-entry depth/shape and events per existing V1 validator. Reject prototype-pollution keys (`__proto__`, `constructor`, `prototype`) recursively in untrusted object shapes (iterative traversal with explicit depth/node budget); never merge arbitrary objects. Validate metadata types, timestamps/date renderability, snapshot structure including event refs, no unknown keys/versions. Reject preview/legacy, wrong IDs, invalid dates, malformed JSON, no valid V1. No decompression, no HTML/URL/import by network. User text rendered as text. Validate before summary/Replay/IDB write, including after load from IDB. No unsafe casts bypassing validator. File names not interpreted as commands. Do not apply changes until import preview shows valid, duplicate, conflicting, invalid counts and privacy choice. Atomic import of selected valid non-conflicting records (all selected or none if storage write fails), skip invalid explicitly reported, no silent partial write. Cancel preview without writing. De-duplicate inside batch and against current transaction. Import default strips names, optional keep via explicit choice. Imported valid publication shape is *not* proof it was actually played/published by server: badge “Nhập từ file · Chưa xác minh”; no network verification; never allow data into live game or host preview. Preserve badge on viewer including Shared; no trust elevation from re-export.

### 5.3 Proposed limits to validate (not measured guarantees)

- Max backup file 25 MiB, max single serialized snapshot 8 MiB, max 200 entries per file, V1 max 10,000 events as existing validator. Proposed soft library warning at 100 games or 20 MiB estimated payload, not an automatic deletion threshold. File limits are guardrails for client memory, not server capacity. Measure valid max-size fixture, adjust explicitly if a valid V1 would exceed proposed cap; show reason and provide single/split export rather than truncation. Export-all must not emit a file the importer cannot read: if over limit, guide selection or split into independently valid backups. Limit aggregate parse/traversal nodes (e.g. 1 million) and depth (e.g. 24) with measurement and consistent export bounds. Do not accept arbitrary nested objects. Use chunked/yielded validation or worker only if measurement justifies; cancellation and no partial write. File sizes use byte length (TextEncoder/Blob), not JS string length. No compression in V1 backup.

## 6. Offline, privacy, performance

Archive is local, not necessarily a fully offline website: once UI/assets are loaded, IDB operations and existing viewer require no room API; cold launch offline may fail if Next.js chunks/fonts/artwork are not cached. Do not promise full PWA/offline reload. If asset fails show text/role label fallback; never lose history. Local data accessible to other users of same browser profile and scripts on same origin; no encryption at rest in scope. Backup can recover across devices/origins via explicit import. Account-free does not mean anonymity. User may delete archive separately. Do not clear credentials or browser settings to manage archive. Data remains in exported files after local deletion; disclose. Never add public indexing, telemetry payloads, automatic sync, remote URLs or public archive links. Any eventual 14F cloud sync requires separate design/consent.

Performance targets proposed for local production measurement: no extra archive chunk before completed game/archive route (or explain shared overhead, target ≤2 KiB gzip initial gameplay JS increase); archive code lazy, no new API requests for save/list/open/import/delete. List first page 100–200 entries p95 ≤150ms after DB open on test hardware, open typical 20-seat snapshot p95 ≤200ms after read, normal save p95 ≤200ms, 10,000-event record open p95 ≤500ms on measured test device, no long blocking UI for bulk import (show status/cancel before commit). Use separate pure validation vs IDB vs browser paint timings. Report device/OS/browser, cold/warm, bytes, medians and p95, sample size; targets may require adjustment with evidence, do not claim true mobile performance from desktop. Compare `ad3a002` with final revision same environment. Keep 14C stress baseline and memory sparse indexing. No replay re-projection in list. Do not make Archive gate gameplay availability.

## 7. Unknown–Unknown & failure policy

| Situation | Required behavior |
|---|---|
| Host rematches while Save dialog open | Captured publication stays fixed; never save next game accidentally. |
| Preview forged as published | Live entry requires authorized finished response; file import unverified only. |
| Legacy fallback after rollout | Show recap as before; no save/export or fake migration. |
| Same room code later reused | Game ID dedup; two different games remain separate. |
| Same game imported twice/different key ordering | Idempotent, preserve local metadata. |
| Same gameId, differing facts/revision | Conflict, keep existing, explicit report. |
| File contains extra auth fields/prototype keys/XSS | Reject invalid structure, render allowed text literally, no external loads. |
| New schema/event kind | Unsupported, no silent deletion or stripping evidence. |
| Browser transaction abort after success event | No success until complete; rollback both stores. |
| Two tabs write same game or delete while saving | Atomic transaction and invalidation; no duplicates/orphan rows. |
| Upgrade blocked by older tab | User guidance, close DB on versionchange, retry; don't reset. |
| Quota/private mode/eviction | Honest local failure, unaffected gameplay, backup advice. |
| Missing artwork/offline chunks | Graceful label fallback when viewer loaded; don't promise cold offline. |
| Name redaction and reimport | Preserve no-name preference; no silent recovery from named import. |
| Device clock changed/timezone | Sort publication timestamp; local saved time separate; guard date formatting. |
| Library empty after site origin change | Explain origin-local scope; restore backup. |
| Malformed record read from IDB | No rendering or export; per-item error and explicit delete. |
| Old saved roles/assets change | Use existing role IDs, unsupported safe fallback; no invented rules. |
| Shared screen / device with multiple people | Names hidden in presentation; local-only privacy warning; no host controls. |
| Refresh or Back from archived viewer | Restore local selection if record exists; no room calls. |
| Delete all during another tab operation | Serialize transaction; invalidate stale state; no background automatic re-save. |
| Huge JSON on mobile | Preflight size, bounded validation, progress/error; no freezing or memory crash. |

## 8. Implementation phases

0. Audit exact HEAD, AGENTS.md, Next installed docs, verification report and 11 fixtures; Graphify/CodeGraph if available. Baseline tests and source/evidence packaging. Document extra unknowns, verify existing archived/pinned semantics and source of authorized result. If 14C polish not integrated, wait for integration before UI edits; pure modules can proceed independently.
1. Pure data contracts: validation, safe redaction, summary, dedup, backup envelope, unit tests including malicious JSON and limits. No server changes.
2. IndexedDB repository: transactions, metadata/payload, upgrades, conflict, failure, invalidation; browser integration tests real IndexedDB and simulated abort/quota; isolate test DB/origin. Do not clear real data in tests.
3. Save and viewer: connect only to authorized published results and captured snapshot; reuse components with context, archived Replay, privacy choices. Live/Pinned/Local regression. No game mutation from archive. Shared keeps names hidden.
4. Library UX and backup: prototype list/grid with 10 eligible fixtures and empty/error states; implement search/filter/sort/favorite/title, import/export, delete one/all, navigation. Use artwork and VI/EN design system; mobile-first, 44px touch, text scaling, keyboard, focus, reduced motion. No heavy new dependency.
5. Verification and handoff: unit/TS/build/API/full E2E, browser real IDB across reload/rematch/tabs, security/reliability regression, performance; include 14E safe data contract for archived and live published read-only export (no image export now). Document real-device caveats and SPEC-13 cases.

## 9. Acceptance matrix (24 groups)

| ID | Must prove |
|---|---|
| D01 | Host AND participant authorized published can save; same fixture valid, exact captured publication. |
| D02 | Preview, legacy, malformed/future snapshot cannot save through live path; no network leakage. |
| D03 | Explicit consent/name choice, default seat-only; no auto-save; pending/error/success correct. |
| D04 | IndexedDB persistence reload, tab close/reopen, same-origin; no account/server. |
| D05 | Rematch while dialog/saving/viewing, old game identity retained, new ID separate. |
| D06 | Same game twice, equivalent ordering, metadata preservation; conflict not overwritten. |
| D07 | Concurrent tabs save/import same ID; unique index, atomicity, no orphan stores. |
| D08 | Abort/quota/unavailable/version errors; no false success, no gameplay disruption. |
| D09 | Library listing summaries without loading all snapshots; filters/sort/search, empty/loading/error. |
| D10 | Rename/favorite metadata only; no mutation to snapshot/hash/outcome. |
| D11 | Open saved Epilogue and Replay after room unavailable; no old room API or controls. |
| D12 | All 10 eligible handoff fixtures correct (identity/life/dusk/double/missing/long names etc.); legacy refused. |
| D13 | Delete one/all scoped to archive; confirmation; no session/deck loss; cross-tab invalidation. |
| D14 | Export one/all valid backup; no auth/private extra fields, default names removed, clear warning. |
| D15 | Roundtrip import/export with equivalent valid snapshot, metadata preserved as defined, source marked imported. |
| D16 | Malformed/oversized/too-many/deep/unknown version/invalid event/extra field rejected before write; bounded work. |
| D17 | Import preview + cancel; duplicate/conflict/invalid counts, selected valid atomic; no hidden overwrite. |
| D18 | Imported provenance cannot be spoofed/escalated; no live-game write; badge in viewer/Shared. |
| D19 | Read validator catches corruption or mismatched id, migration/blocked open fails closed; no destructive auto-reset. |
| D20 | Privacy: no tokens, telemetry content, SSR, URL names or remote upload; Shared hidden names; literal XSS text. |
| D21 | VI/EN, 360/390/1366/1920, 200% text, keyboard/focus/screen reader/reduced motion, 44px controls. Real devices tracked separately if unavailable. |
| D22 | Offline after assets loaded, missing assets fallback, browser storage warning, backup across origins/profile explicit; no full offline claim. |
| D23 | Matched performance measurements, 100–200 entries, 20 seats/30 nights, 10k events, bulk import, initial JS and no new API. |
| D24 | All baseline and new suites PASS on same final revision; 14A/B/C, security, recovery/reliability unchanged; documented release gates. |

Use explicit PASS/PARTIAL/FAIL/NOT RUN per group, link command outputs and evidence. Real device/browser support (Safari/iOS, Android Chrome, private profile, actual keyboard/screen reader) report precisely; do not substitute desktop emulation. Use synthetic fixtures only, no player names from production. Include test cases for imported labels containing markup, extreme safe integers for dates, unknown types and corrupted store. Stress fixture 10,000 events is local client stress, not proof server supports that payload.

## 10. Definition of Done and handoff

Create `Spec/spec-14d-verification.md` with baseline and final commit, acceptance matrix, module/contract decisions, migration policy, user privacy behavior, error/failure evidence, screenshots of save/empty/library/viewer/import/conflict/quota states, browser coverage, measurements and remaining gaps. Test commands: `npm test` (add archive unit suite), `npx tsc --noEmit`, `npm run build`, new `tests/archive-browser.mjs` (add to full E2E), existing Epilogue/Replay browser tests, Chronicle API integration, security/recovery/reliability tests and `npm run test:e2e` on final production local revision. Record actual exit and full logs; no production deployment. If real device checks unavailable, leave PARTIAL and add SPEC-13 plan; never label COMPLETE without agreed acceptance. Maintain source/evidence separate packaging script, no browser DB, backup files, credentials or real histories in ZIP.

14E handoff: document read-only validated local entry/snapshot API, imported provenance, privacy options, no-name defaults, viewer context, allowlisted metadata. 14E may export images from both authorized live and saved records, clearly labeled if imported; no cloud upload by default. 14F deferred. Avoid designing cloud sync in 14D.

**Final product principle:** One game, one truthful published history, saved only by deliberate user choice. The library is a private local collection, not a replacement for live game state or a promise of permanent storage.
