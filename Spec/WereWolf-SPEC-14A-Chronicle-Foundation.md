# SPEC-14A — WereWolf Chronicles: Chronicle Foundation

- Status: PROPOSED — not implemented
- Baseline: `ma-soi-spec-10b-20261211.zip`, inspected 11/12/2026
- Depends on: SPEC-06, SPEC-09, SPEC-11; coordinate integration after SPEC-12
- Follow-ups: 14B Epilogue & Highlights, 14C Replay, 14D Local Archive, 14E Share Export

## 1. Product intent and scope

WereWolf is an assistant for an in-person game, not a replacement for the tabletop conversation. Chronicles preserves what the app actually knows about a finished game. It must never invent what happened around the table.

14A builds a reliable, versioned, publication-gated data foundation. It does not build new pages, replay animation, highlights UI, IndexedDB persistence, image export, cloud history, accounts or monetization. Preserve existing FinishedGame UI and rematch. No changes to game rules, winner logic, deck availability, hidden information or host permissions as part of this SPEC. If audit identifies a gameplay bug, document it separately with a reproducer and do not silently fix it under 14A.

### Delivery boundary during SPEC-12

Phase 0 (read-only audit, fixtures, design contract) and isolated pure Chronicle functions can be prepared now on a separate branch. Do not change shared gameplay, console, API or host/player UI files until SPEC-12 changes are integrated and reviewed. Re-audit HEAD and run baseline on the integrated branch. Do not overwrite another Agent's changes. No production deployment without explicit approval.

## 2. Verified baseline and gaps

Source paths are relative to the repository root. Verify against current HEAD before editing.

| Source | Existing behavior | Gap / implication |
|---|---|---|
| `lib/recap.ts` | `CommittedStory`, `StoryFact`, `StoryBeat`, `FinishedGameSnapshot`, `buildRecap`, `confirmedWinner`; final roster, winner seats, events and complete/partial coverage | Event IDs `${gameNo}:${index+1}` are room-local; no separate schema version, independent game identifier or start time. Stats.eliminated counts final dead seats, not all death events. |
| `lib/manual.ts`, `commitManualNight` | Projects target choices and resolution outcomes into structured facts, including morning death count | Many facts do not include actor identity, private result or effect provenance. A target is not proof of success. The fact list is grouped by role then outcomes, not a complete chronology of every private call. |
| `lib/game.ts`, `resolveNight` | Returns structured guarded/saved/converted/elder outcomes and resolved deaths; other effects may only appear in state or notes | Blessing, delayed bite, role changes, and other effects need explicit coverage audit; do not parse translated log strings as canonical evidence. |
| `app/api/room/route.ts`, `deal` | Increments gameNo, initializes story, game state, drafts | No authoritative per-game start timestamp; `createdAt` is room creation time. `roomInstanceId` already exists for recovery, but must remain internal. |
| `manualPublishNight`, `manualPublishDay`, `manualResolveHunter`, `manualOverride` | Appends facts on committed paths; existing revisions, receipts and CAS | Audit all actual commit paths including day with two votes, revival, relationship edits, and role changes on `manualStartNight`. |
| `manualPublishFinish`, GET recap | Persists snapshot when verified winner is published; host gets separate finishReview; eligible seated player receives finished only after publication; fallback reconstructs partial recap for older rooms | Preview and publication currently share snapshot shape. Preserve permission gates. Legacy fallback must not be mistaken for complete or given a random identity per GET. |
| `rematch` / `reset` | Clears story and finished; room reused | Local archive will need independent immutable snapshot. Do not change current room retention under 14A. |
| `components/FinishedGame.tsx` | Cards + Story tabs, winner, role changes, Double Face hands, timeline, partial warning | Reuse existing recap. New fact types need a safe rendering fallback and bilingual handling. |

Baseline inspection: imported ROLES with Node 22.16.0 and counted 53 IDs. `npm test` completed all nine existing suites with assets extracted. Build/E2E not independently executed in this authoring environment. Findings here are source inspection and proposed requirements, not implementation or full coverage certification.

## 3. Data contract: stable identity, time and publication

### 3.1 Identity and lifecycle

- Allocate a cryptographically random opaque `gameId` on server, once per successful deal transaction. UUID v4 or equivalent 128-bit random ID is recommended. It is an identifier, never a credential. Do not derive it from room code, player names, host token or recovery secret.
- Persist identity and `startedAt` together with room game state and story in the same atomic CAS commit. A replayed deal receipt must return the original ID/time, not create a second game. Lost response and retry must be covered.
- New deal after rematch/reset must have a different gameId. Changing host token, hostEpoch, room name or player device must not change gameId. No extra database write outside existing CAS for a game identity.
- Preserve `gameNo` and `publicRevision` semantics; do not use gameNo as a globally unique archive key. Keep roomInstanceId internal; do not publish it or repurpose it as a credential-free link.
- `startedAt` = server epoch milliseconds at accepted deal. `publishedAt` = server epoch milliseconds at accepted finish publication; elapsed time includes pauses and time before publication, not pure active play. No room-createdAt proxy. If timestamps are missing, invalid or reversed, duration is null/unknown; do not fabricate it.
- A game with pending Hunter or unconfirmed winner cannot be published. Reset/cancelled games are not automatically published Chronicles. Do not add forced finish in 14A.

### 3.2 Versioned envelope (illustrative TypeScript; reconcile with existing types)

```ts
type EvidenceCoverage = 'complete' | 'partial' | 'unknown' | 'not-applicable';
type ChronicleCoverage = {
  chronology: EvidenceCoverage;
  lifeStatus: EvidenceCoverage;
  roleHistory: EvidenceCoverage;
  abilityOutcomes: EvidenceCoverage;
  votes: EvidenceCoverage;
  timing: EvidenceCoverage;
};
type PublishedChronicleV1 = {
  schemaVersion: 1;
  publication: 'published';
  gameId: string;
  gameNo: number;
  publicRevision: number;
  startedAt: number | null;
  publishedAt: number;
  // Reuse existing ruleset, winner, roster and events fields via explicit projection.
  coverageDetail: ChronicleCoverage;
};
```

This is not a complete replacement for `FinishedGameSnapshot`. Prefer a backwards-compatible extension/adapter and pure selectors over duplicating snapshots. A preview may share internal builder logic but must have a distinct type/discriminator `publication: 'preview'`; never eligible for archive/export. Unknown or legacy version must fail closed for new capabilities while keeping existing end-screen behavior.

`publishedAt` presence alone is not an authorization check. Publication must originate from the accepted server finish mutation and corresponding public state, not client input, local clock, draft or winner candidate. Archive/export validators are data checks, not server authentication. Future imported snapshots must be labelled as local/imported, not verified server results.

### 3.3 Legacy compatibility

Legacy rooms already published may have no stored snapshot or new metadata. Preserve old GET fallback and partial warning. Avoid inventing role history or exact time. If old frozen snapshot is missing gameId, normalize using a clearly scoped deterministic legacy key only if sufficient stable nonsecret identity is available server-side; otherwise represent ID as unavailable and do not promise dedup/archive eligibility. Do not generate new random values during GET, silently mutate published roster, or expose recovery identifiers. Old snapshots stay readable even when new archive capability is unavailable. Additive fields should tolerate old clients; document schema evolution and downgrade behavior. Do not require a database wipe.

## 4. Event model and accuracy policy

Keep the old StoryFact projection for existing UI. Extend or adapt to a minimal typed event stream only where evidence exists. Do not ship two permanently divergent event logs. Canonical new events should include stable `eventId` (scoped by gameId), monotonic `sequence`, phase kind/number and optional day vote index, semantic fact kind, actor references (seat(s), role-at-event if known; pack/group when appropriate), target seats, typed outcome and optional causal reference to a known event. Use null/unknown or omitted fields when evidence is absent. Avoid undefined semantics such as an empty actor list implying no actor. Use semantic enum codes, not translated UI strings, for new facts. No raw free-text operator notes or private debugging payload.

Distinguish:
- action recorded: actor/pack chose a target or used a power;
- outcome resolved: actual effect, prevented effect, no-effect only when known;
- state transition: committed death, revival, effective role/faction change, relationship change;
- publication: event visible to eligible clients only after finish publication.

Order only what the engine can prove. Facts from a single resolution batch may share a batch identity; sequence orders recorded facts, not precise real-world timing. Never infer call order from array order or pretend all private feedback was observed by a player. For information roles, record the exact result only when the engine/committed console explicitly knows it at that time; preserve historical feedback (Lycan may appear as wolf but be village). Do not recompute historical results from final roster. Exclude fake wake from real action stats and do not turn a skipped/spent power into a use. A manual/physical action that cannot be observed must remain unknown or explicitly marked as manual report.

When an outcome is causally important but engine only reports notes, prefer adding a narrow typed output at the existing resolution boundary without altering decisions. State diff may capture unambiguous role/faction/life transitions, but must not guess causation. Validate actor/target seat membership including dead targets for Medium; avoid global 'all targets alive' assumptions. Multiple actors, inherited roles, Double Face and shared wolf decisions must not be collapsed to an arbitrary seat. No blanket audit of raw GameState into public event fields.

### Commit boundary checklist

| Path | Required handling |
|---|---|
| deal | initialize identity, time and evidence coverage; initial roster semantics |
| manualRecordAction / manualConsole / preview | no append of draft or unconfirmed Chronicle facts |
| manualPublishNight | append final accepted actions + actual outcomes once, not prior edits |
| manualPublishDay | capture accepted vote decision, optional tally, execution/immunity/substitution/death; distinct votes in double-vote day |
| manualResolveHunter | separate accepted response and downstream effects; preserve precedence |
| manualStartNight | capture provable committed role transitions such as Drunk activation, only after successful CAS |
| manualOverride | record only committed permitted state changes; distinguish moderator adjustments from normal game effects; no arbitrary free-text reason export |
| saveGame / legacy / reset | audit any bypass; mark coverage partial/unknown when cannot account for transition; do not add new write permissions |
| manualPublishFinish | freeze projection exactly once, winner from existing engine; no recompute on later GET |
| host recovery/transfer | preserve identity, chronology, receipts; no event about credentials |

## 5. Role evidence matrix — all 53 IDs

This matrix is a test/audit agenda, not a claim that every mechanic is already represented or automatically observable. Confirm the authoritative rules and resolution paths in `roles.ts`, `ultimate-roles.ts`, `game.ts`, `manual.ts`, `manual-console.ts`, `manual-day.ts`, `double-face.ts`. A role may be passive, manual-only, or unsupported by a given deck. Do not introduce gameplay or force tracking of in-person behavior. For every RoleId record in verification: current fact source, action/outcome/transition coverage, gap disposition, at least one fixture or explicit not-applicable reason. Multiple roles in a game can share one fixture.

| RoleId | Evidence / edge case to verify |
|---|---|
| villager | no night action; only recorded aggregate votes, not individual behavior |
| seer | chosen target vs historical result; inherited Seer actor |
| guard | selected target vs guarded bite; target can die by another cause |
| witch | save/poison separate, spent/skip, blocked bite vs actual survival |
| hunter | pending shot, skipped shot, cascades, finish precedence |
| cupid | pair, affiliation, pair cancellation, linked death, correct winners |
| elder | first bite survived vs subsequent death |
| idiot | revealed and survives, voting restriction; no death fact |
| prince | first execution immunity vs later execution |
| cursed | conversion at commit, initial vs current faction |
| lycan | historical seer result must not be confused with faction |
| mason | recognition only if recorded; no invented player interaction |
| littlegirl | physical peeking unobservable; only recorded moderator effects |
| medium | dead target allowed; historical result |
| fox | actual neighbor scope/result, lost ability vs selected target |
| beartamer | confirmed growl or silence; don't fabricate neighbor deductions |
| apprentice | promotion/manual handling when supported; otherwise unknown |
| scapegoat | tie outcome and substitution, any recorded voter restrictions |
| mayor | weighted tally, no invented voter identities |
| wolf | pack actor, one/two targets only when valid; no assumed individual votes |
| wolfchief | final pack decision vs suggestions; skipped decision |
| alphawolf | curse selection vs actual conversion, guard/save interaction |
| wolfcub | extra bite eligibility after death, blocked/unused second target |
| wolfseer | target and actual historical feedback |
| minion | recognition if recorded; faction not inferred from appearance |
| sorcerer | target and actual feedback, distinguish from Seer result |
| whitewolf | distinct kill attempt and resolved death; solo winner |
| tanner | execution-based victory; not any death |
| serialkiller | kill cause, prevention, solo winner |
| piper | targets vs confirmed charm; repeat/unknown effects, solo winner |
| auraseer | special-role feedback at time of action |
| mysticseer | role-at-event not final role |
| beholder | recognition result if committed; no imaginary action |
| pi | one-use inspection and historical neighbor result |
| diseased | wolf bite death triggers next-night restriction if verified |
| oldman | timed death at actual phase and recorded cause |
| oldhag | recorded target vs applied day restriction; no claims about physical absence |
| spellcaster | recorded target vs applied speech restriction; no claims about speech |
| toughguy | delayed bite scheduled vs eventual death and intervening changes |
| troublemaker | effect creates two distinct day votes; no duplicate on retries |
| pacifist | physical voting obligation not observable unless recorded |
| ultimateidiot | physical voting obligation not observable unless recorded |
| ghost | first-night death and subsequent committed clue only |
| insomniac | recorded feedback only; not actual observation of table |
| priest | blessing chosen vs actual prevented death; distinguish guard and potion |
| martyr | committed substitution, actual condemned/affected seats and death |
| lonewolf | hunts with pack but has independent win condition |
| dreamwolf | activation after wolf death when supported; no fake wake counted |
| vampire | delayed target and eventual day death; no death at targeting time |
| cultleader | recruit choice vs accepted affiliation/effect; winner seats from engine |
| hoodlum | target pair, death requirements and co-win; no invented scoring |
| doppelganger | inherited role and timing, spent powers not reset, actor-at-event |
| drunk | reserve-role activation on committed night transition; no early disclosure |

Automated coverage guard: compare matrix keys to Object.keys(ROLES), reject missing/extra IDs. For Double Face test both current rulesets from `DOUBLE_FACE_RULESETS`; preserve original two-card order, actual abilities and effective faction. Do not assume one seat has exactly one ability.

## 6. Statistics and coverage invariants

Create pure selectors (e.g. `lib/chronicle/statistics.ts`) over the published projection. All results deterministic; no Date.now in selectors. UI localization separate from calculation.

- players = unique roster seats; alive + finalDead = players. Existing stats.eliminated retains its meaning (final dead seats). Do not silently rename or redefine existing API fields.
- Death events, distinct seats ever dead, revivals, and final dead count are different metrics. If coverage insufficient return unknown or clearly label observed lower bound, never zero by default. A revived seat can die again legitimately.
- Count completed nights from confirmed resolution facts, not max phase number alone. Day/vote counts distinguish two votes on one day. If last phase is incomplete, do not call it a completed chapter.
- Duration only from valid timestamps. If server time moves backwards, omit duration and mark timing unknown; no absolute-value repair.
- Aggregate votes are not individual ballots. Missing tally differs from zero; abstentions null differs from zero. Do not compute per-player voting accuracy, MVP, skill rankings, causal counterfactuals or inferred motives.
- Winner label/reason/seat set come from existing authoritative builder and engine. Do not infer winners based on survival or role name; support draws, converted players, Cupid, solo and additional co-winners. Any discovered mismatch is a separate rules issue with a reproducible fixture.
- Replay eligibility is per dimension: if chronology is known but role history partial, show chronological facts without reconstructing precise historical roles. No fake full replay. `complete` means complete for the declared in-app evidence contract, not all real-world actions. Document which signals are intentionally unobservable.
- Keep final frozen snapshot as authoritative even if a replay-derived state differs; report inconsistent coverage and avoid impossible claims. Do not repair by silently inserting a fabricated event.

## 7. Security, privacy and reliability

Maintain SPEC-11 allowlists, auth gates, no-store responses, tickets, rate limits, CAS and receipts. Test with exact role and token combinations, including guest, invalid token, unseated token, host without game query, player before finish, player after finish, recovered host and old host. An eligible seated participant (including dead players) can read only the current published game under existing rules. No new historical GET endpoint, no public gameId lookup, no archive link. GameId is not proof of permission. No new sensitive role metadata in lobby, pre-finish player API, WebSocket payload, telemetry, error message, URL, persisted client cache or analytics. Private host preview remains host-only; prevent preview from entering shared/archive/export interface. Preserve post-rematch removal from server player/host views. Keep credentials, private drafts, notes, recovery verifiers, roomInstanceId, IPs and internal logs out of snapshot using explicit field-level projection. Do not spread `Room`, `GameState` or `manualDraft` into the output.

Names are user-provided data: render as text, escape safely, respect existing name limits; future export defaults to anonymized names and user-controlled inclusion. Do not introduce cloud persistence or automatically save personal data in 14A. Do not log names/roles/events in telemetry. Use only synthetic fixtures in committed test assets, avoid real room dumps. Validate version, sizes, enum values, unique seats/IDs, references, phase/sequence monotonicity where guaranteed, numeric ranges, known event kinds and consistency. Legacy unknown event kinds must not crash UI; omit unsupported event render and mark coverage. No unbounded parsing of future imports. Reject malicious fields; never execute data as code.

Do not enlarge hot GET/WS payload with new Chronicle facts before publication. Measure serialized room size and published snapshot bytes on representative long games (7/15/20 players, many rounds and multi-action effects). Compare current storage backend limits and 11's latency targets on integrated branch. Keep Chronicle building off normal read hot paths; persist snapshot on publication, no rebuild every polling read for new-format games. Document growth policy; never silently truncate facts and claim completeness. If limits require a cap or separate persistence design, report it with actual measurements before implementation. Keep old replay receipts stable; do not change digest input incompatibly for in-flight retries. Commit event append and game state together; duplicate, rejected, stale or CAS-losing mutations create no extra facts. An idempotent retry returns original published data, not a new clock value/sequence. Avoid changing room TTL or rate limit policy in this SPEC.

## 8. Implementation phases and ownership

### 0 — Read-only audit and baseline (safe while SPEC-12 is in progress)
Read AGENTS.md and current SPEC-06/09/11/12. Consult installed Next.js guides as required by AGENTS.md. Use existing CodeGraph/Graphify index if present; do not add runtime dependencies or assume index is installed. Map all state mutations, typed facts and client read paths. Produce 53-role coverage ledger and synthetic fixtures including existing legacy snapshots. Run baseline. Identify evidence gaps and label them `instrument`, `already covered`, `unknown/manual`, `not applicable`, or `separate gameplay defect`.

### 1 — Pure foundation (isolated branch)
Add minimal versioned types, evidence coverage, safe normalization/validation, selectors and tests, e.g. `lib/chronicle/{types,validation,statistics}.ts`. Existing recap types remain source of truth; avoid cyclic imports and parallel recap builders. Do not modify shared files yet. Keep public interface small and documented.

### 2 — Server lifecycle and events (after SPEC-12 merge)
Rebase onto integrated HEAD and repeat baseline. Add authoritative game identity and timing to deal/finish atomic paths, explicit preview/published types and narrow event instrumentation in existing commit paths. Derive facts from real engine outcomes only. Prefer small helper modules to further expanding route.ts. Do not rewrite storage or game engine. Preserve existing role feedback, API contract, receipts, revisions and authorization. If source conflicts exist, resolve with actual integration review before merging; no parallel edit of console state or host page.

### 3 — Backward-compatible presentation
Adapt existing FinishedGame only as necessary for new evidence types, missing data, duration semantics, and VI/EN. No new Chronicle navigation, replay or visual polish. Keep existing Cards/Story tabs, responsive layout, both Double Face hands and rematch UX. Add no new dependencies without demonstrated need. Ensure old and new snapshots render without crash.

### 4 — Verification and handoff
Run all tests and collect actual output. Record before/after sizes and performance, unresolved coverage, API compatibility and source references. Only after this pass can 14B, 14C, 14D and 14E consume the data foundation.

## 9. Acceptance tests (minimum)

Use deterministic clocks/IDs at pure test boundaries; generate random IDs in production server path. Use existing test helpers and memory backend first, then configured Worker integration if available. New `tests/chronicle.test.ts` should join npm test; integration cases may extend existing E2E suites or be isolated with documented commands.

| ID | Scenario | Expected |
|---|---|---|
| A01 | Two rooms with gameNo=1; same room rematches; code reused | Distinct gameId, stable event namespace, no collisions |
| A02 | Deal response lost/retry/CAS loser | Original committed ID/time; no new facts or duplicate game |
| A03 | Host transfer/recovery, old host revoked | Same game identity, authorized read only, no credential facts |
| A04 | Preview vs published, pending Hunter | No archive-eligible preview; no early publication |
| A05 | Guests, invalid token, unseated or pre-finish players | No private Chronicle fields or history lookup |
| A06 | Successful finish, polling, repeated receipt | Same frozen published snapshot for eligible clients; no-store |
| A07 | Rematch/reset then new deal | No old published data returned as current; no changed rules |
| A08 | Old frozen and reconstructed legacy recap | Existing UI works; no fabricated identity, duration or events |
| A09 | Time absent, invalid, reversed | Unknown duration, no guessed numbers |
| A10 | Draft edits, fake wake, preview and failed commits | No published facts from rejected/draft actions |
| A11 | Duplicate/stale concurrent mutation | Exactly-once successful effects and sequence; no lost committed facts |
| A12 | Guard + save + poison interactions, multiple wolf bites | Separate selections and actual outcomes; no false survival claim |
| A13 | Lycan, information roles, role change | Historical feedback not recomputed from final faction |
| A14 | Hunter cascade, Cupid pair, revival then second death | Correct observed death/revival events; finish precedence |
| A15 | Curse, Drunk, Doppelgänger, manual adjustments | Only provable transition and time, otherwise partial/unknown |
| A16 | Priest, toughguy, vampire, troublemaker, martyr | Correct delayed/substitution effects or explicit gaps; two votes distinguished |
| A17 | Vote missing/zero/weighted, no execution, immunity | Correct tally semantics; no invented ballots or deaths |
| A18 | Winner types: wolf, village, solo, draw, Cupid, vampire, hoodlum co-win | Matches existing winner contract; no inferred wins from survival |
| A19 | Role coverage matrix | Exactly all 53 current IDs with fixture/evidence or explicit gap |
| A20 | Both Double Face rulesets, allowed sizes | Two cards preserved in order; hidden info unchanged before finish |
| A21 | Malformed/unsupported version, invalid seats, oversized fixture | Safe rejection/degradation; no crash or unsafe render |
| A22 | Long names, VI/EN, unknown facts, mobile/desktop | Existing recap usable; no broken translation or layout regression |
| A23 | Long game/20 players, normal polling + published snapshot | Measure payload, storage and latency; no pre-finish leak or significant unreviewed regression |
| A24 | Legacy path, recovery, security and WebSocket regression | Existing suites pass, invalidation-only messages unchanged |

Unit test baseline, TypeScript check, production build, browser E2E and relevant `test:limits`, security/recovery/reliability suites must be attempted. Run the configured Cloudflare integration suite if available; do not claim production test from localhost or simulated backend. For missing dependency/backend/browser, record blocker and leave related criteria pending. Do not use real user rooms or deploy to run tests without approval.

## 10. Definition of Done and next SPEC handoff

- New games have stable opaque identity, correct lifecycle timestamps and immutable publication projection, with verified retry/transfer/rematch behavior.
- Preview cannot be treated as a published Chronicle; auth and legacy behavior preserved.
- Coverage declared per evidence dimension, every role audited, unknown/manual gaps clearly recorded. Full historical reconstruction is not a requirement if source cannot support it; no false completeness claims.
- Existing gameplay and winner behavior unchanged; tests cover committed facts, transitions, missing data, both Double Face modes and security regressions.
- New data types and selectors usable by 14B/14C/14D/14E without a second recap engine. No archive, new UI or cloud retention introduced prematurely.
- Performance/payload evidence and operational constraints recorded against baseline; no unreviewed regressions or unsupported production claims.
- Create `Spec/spec-14a-verification.md`: baseline commit, branch and SPEC-12 integration status, changed files, event catalog, 53-role audit ledger, fixture commands/results, before/after payload measurements, coverage limitations, security proof, migrations/downgrade, decisions differing from this SPEC, remaining blockers and next SPEC contract.
- Mark COMPLETE only after mandatory verification passes and scope exceptions are documented and accepted. A partial pass stays OPEN. No production deployment.

14B consumes truthful statistics and evidence-backed highlights. 14C replays recorded chapters without rerunning game logic. 14D stores only eligible published snapshots locally with explicit consent and stable game IDs. 14E generates privacy-controlled share outputs. 14F cloud is deferred. SPEC-13 real-table playtest findings may reprioritize those phases; do not promise features based on synthetic demos alone.
