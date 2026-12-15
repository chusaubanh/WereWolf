# SPEC-14C — WereWolf Chronicles: Game Replay

**Status:** PROPOSED · **Baseline:** source `6aa051e` (SPEC-14B), rebase onto verified visual-polish HEAD before integration.\
**Product intent:** Tái hiện những diễn biến đã ghi nhận của một ván Ma Sói trực tiếp bằng bàn chơi nhìn từ trên xuống.\
**Dependencies:** Chronicle V1 (14A), Epilogue (14B). 14A Redis mixed-version/rollback remains a release gate; 14B B21/B22 physical testing and B23 performance evidence remain independent. No production deploy without approval.

## 1. Objectives / non-goals

- Replay should answer: ai được chọn, điều gì được ghi nhận, điều gì thực sự xảy ra, và vai/phe thay đổi ra sao.
- It is an evidence playback, not a recreation of conversations, exact timing, or a new game mode. Use committed sequence, not real-time seconds. No LLM or simulated missing events, no replay of engine/RNG.
- Personal and Shared use the same model. Offline-capable once an authorized snapshot is retained in memory. No new API, websocket, spectator room, persistence, import, public link or account. 14D handles archive; 14E export.
- Keep existing 14B tabs, styling and rematch semantics. No changes to gameplay, role rules, Chronicle schema, API or Game Master UX. If a true data-contract defect is discovered, report separately instead of inventing fields.

## 2. Source audit and integration gate

Read AGENTS.md, SPEC-06/11/12/14A/14B, `Spec/spec-14a-data-contract.md`, `Spec/spec-14b-verification.md`, `Spec/fixtures/chronicle-v1-handoff.json`, `lib/recap.ts`, `lib/chronicle.ts`, `lib/chronicle-events.ts`, `lib/epilogue.ts`, `lib/epilogue-story.ts`, `components/chronicle/Epilogue.tsx`, its CSS and all host/player finished consumers. Use existing graph index if available. Do not overwrite the 14B polish branch. Start pure modules and fixture-only prototype independently; integrate after merge and baseline regression. Baseline in this authored spec: all 11 unit suites pass in source 6aa051e; no independent browser/build claim.

Contract facts:
- `PublishedChronicleV1` extends recap with UUID, `publication: published`, `schemaVersion: 1`, `publicRevision`, `startedAt`, `publishedAt`, `coverageDetail`. `isPublishedChronicle` validates shape, not authorization. Accept only authorized API snapshot or trusted in-session copy via existing finished boundary. Never accept preview from host finishReview. Legacy recap stays in 14B, with a clear unavailable replay explanation.
- Events are ordered by one-based `sequence` and `id = gameId:sequence`. Each has phase setup/night/day/finish and structured fact. Multiple facts from one commit do not establish exact table action times; no per-event timestamps or reliable transaction grouping in V1. Do not invent commit IDs.
- Current coverage is often partial for chronology/lifeStatus/roleHistory/abilityOutcomes/votes, complete timing only when server timestamps valid. Missing does not mean false or zero. Setup and victory alone are valid; no fictional chapters.
- `roster` freezes initial assigned card/faction, final role/faction/status and optionally ordered Double Face hand. It is authoritative for final state, not continuous historical state. Winner seats authoritative independently of alive status/faction. Names synthetic in fixtures.
- Concrete fixture `identityChanges`: Drunk assigned `drunk`, observed transition `villager -> guard` at night 3; Doppelgänger and Cursed have recorded transitions. Do not treat initial assigned role as effective role. `duskAndSubstitution`: vampire initial faction `solo`, final `vampire`, may lack explicit transition. Never retrofill. `lifeCycle`: same seat dies, revives, dies again. `missing`: no intermediate evidence. `legacy`: not eligible. `longNames`: 20 seats.

## 3. UX design — The Table of Truth

### 3.1 Desktop personal
Wide layout scoped to finished view. Header: Chronicles / Replay, current chapter, evidence label, back to Epilogue. Main left/table ~65%, right event inspector ~35% (flexible); bottom sticky transport. Use round/elliptical layout with seat numbers stable clockwise from top; this is a diagram, not claimed actual seating. Up to 12 seats use ring if readable, 13–20 use adaptive rectangular/grid or two-ring only if seat order remains obvious and buttons stay accessible. Provide list alternative on all devices. Never use final status/role as historical background. Art may decorate assigned-card or confirmed observations, labeled explicitly; do not imply artwork identifies effective role at unknown time. Distinguish focus/target/observed life and identity by text+icon as well as color. No arrows from inferred actor or inferred voter. Center displays phase, not invented actual timing.

Inspector: event title + fact description via `describeStoryFact`; evidence sequence and phase; selected seats and explicit holder if recorded; recorded result separate from target/intent; uncertainty notice; vote index and aggregate tally if present. No repeated event log dominating table. Select seat to see assigned card, last recorded observations and their event anchors; allow return to event inspector. Final roster available as explicitly labeled final result, not mixed into historical state. Use published identity changes as before/after pairs, not a guessed ongoing timeline.

### 3.2 Mobile
Top current phase and recorded step; compact table/grid (not force 20 seats into a circle); accessible list/seat detail. Sticky controls with safe area, 44×44 CSS px target design, no horizontal overflow. Inspector in flow or non-blocking sheet; never hide transport or steal focus on autoplay. Chapter picker accessible. Test at 360×640, 390×844, 844×390, text zoom 200%. Retain position on rotate and list/table toggle.

### 3.3 Shared Epilogue
Reuse 14B presentation boundary and privacy settings. Large labels, high contrast, fullscreen optional and fallback. Hide display names by default (including inspector, aria labels, tally, selected seat and generated copy). No host controls, token or URL sharing of game ID. Host advances manually by default; autoplay optional. Pause for group discussion; no automatic rematch, finish exit or chapter narration audio. Fullscreen denied/exit and visibility change are safe. No cross-device synchronized presentation.

### 3.4 Transport
Start at setup when opening Replay normally. Next/Previous fact, previous/next recorded chapter, scrubber indexed by event count, chapter picker and jump from Story or Highlight evidence by stable event ID. Default paused. Optional Play/Pause with 0.5×/1×/2× illustrative speed (base ~1.5s/fact), no real elapsed gameplay representation. Pause on manual scrub, detail opening, hidden tab, mode change and completion; no auto-resume. Keyboard Left/Right and Home/End scoped to replay controls (not capture typing, dialogs or Radix tabs); Space toggles on control. No loop; restart explicitly. Reduced motion disables nonessential transitions, autoplay remains user-initiated, no rapid live announcements. Keep focus stable and announce manual step politely. Use labels “Sự kiện 6/18” not “00:12/00:45”. Chapter list only phases present; no invented empty nights.

## 4. Replay model — data truth before visual state

Proposed pure modules: `lib/replay.ts` or `lib/replay/{types,projection,effects}.ts`; avoid parallel recap structures. `buildReplayModel(authorizedSnapshot)` returns chapters via `storyChapters`, stable event index, assigned roster, sparse observed frames and coverage notices. `projectAt(sequence)` deterministic and nonmutating; no network. UI owns cursor/speed/play state/mode/selected seat. Cache compact checkpoints or precomputed sparse changes, avoid deep clone all 20 seats × 10k events. Recompute from nearest checkpoint or prefix; backward seek identical to fresh projection. Use `sequence` for ordering; do not sort by timestamp. Validate once at publication boundary; no repeated full validation on every keypress.

### 4.1 Evidence layers
1. Assigned card: roster.initialRoleId/initialFactionId and ordered hand, label “Lá bài được chia”/“Phe ban đầu”; never use as proven effective role, especially Drunk, Double Face, Vampire. Hand is frozen publication data; no fabricated flipping/activation history.
2. Historical life: initialize unknown unless an explicit trusted fact or independently documented contract guarantees life at setup. Default unknown for partial coverage. `death` -> last recorded dead; `revive` -> last recorded alive, with source sequence. Carry as *last recorded*, not continuous guaranteed status. Death twice without revival = conflicting/incomplete history, not silently repaired. `morning.deaths` is an aggregate, never assign deaths to guessed seats.
3. Historical identity: `identityChange` provides observed before/after, source, event anchor. Last recorded after value only; initial assignment mismatch may be valid, show gap rather than invent transition. Do not apply `nightOutcome converted` as precise role update if no identity fact. If before mismatch with previous observed after, mark gap and keep current explicit observation. No backward fill from final roster.
4. End frame: authoritative roster.finalRoleId/finalFactionId/status/winner.seats, label “Kết quả đã công bố”. If reconstructed observations differ/missing, show coverage note; do not insert fictional event to reconcile.
5. Action focus: current event's targets and optional explicit actor/holder only. Clear transient selection/effect on every seek. Links between seats only for explicit relationship or substitution, investigation with explicit holder; distinguish relation from causal arrow. Multiple targets are recorded choices; don't infer order/actor. For group verdicts, only highlight explicitly referenced seat(s); don't invent neighbors. Use fact-specific chips, not color alone.
6. Pending/relationship observations: vampireScheduled and vampireResolved are separate. A resolution can precede death fact in recorded sequence; use explicit outcome text but life state changes only on death/revive. Don't infer cancellation or death; unresolved at finish = “chưa ghi nhận kết quả”. Pairing across multiple schedules only when contract uniquely supports it; otherwise show raw schedule/resolve events. Lovers set/clear explicit only; last recorded relationship, not guaranteed current when coverage partial. Martyr substitution shows condemned -> martyr, no death until separate fact. Hunter selection, immunity and delayed effects do not themselves imply death. No synthetic protection duration.

### 4.2 Event rendering matrix (all current fact kinds)

| fact.kind | Table / inspector behavior |
|---|---|
| setup | Assigned roster; historical fields unknown per coverage |
| victory | Published final roster & winner seats; null faction allowed |
| nightAction | Highlight seats; action label, no fabricated actor/outcome |
| ultimateAction | Highlight seats and role label, not inferred actor |
| ghostClue | Letter only |
| nightOutcome | Explicit outcome on referenced seat; no inferred life/identity |
| specialOutcome | Blessed/deferred effect; no guessed duration |
| investigation | Holder if supplied + seat + recorded matched verdict; never re-check final role |
| knowledgeVerdict | Beholder/Insomniac/Mystic Seer/Aura Seer/P.I. recorded result, optional holder; null seerSeat not arbitrary target |
| vampireScheduled | Target and schedule observation |
| vampireResolved | Recorded died/noDeath result; separate death fact |
| martyrSubstitution | Explicit condemned seat and substitute; separate death |
| identityChange | Before/after role and faction, source; update last observed identity |
| lovers | Pair relation or explicit clear |
| bear | Recorded growl / silence; no guess of exact wolf neighbor |
| morning | Aggregate deaths, not per-seat mutation |
| vote | Chosen seat/null, voteIndex if present, tally and nullable abstentions; no individual voter arrows |
| immune | Recorded immunity, no unrelated inferred vote state |
| hunter | Recorded target/null; separate death fact |
| death | Update last observed life, display exact cause |
| revive | Update last observed life, no role change inference |

Unknown/unsupported fact if an authorized future adapter allows it: display generic evidence unavailable, don't crash or infer. Current strict V1 validator may reject unsupported facts; keep safe 14A legacy fallback and no replay. Render names as text, not HTML; use localization and existing role labels. Validate known event references; missing highlight anchor gracefully falls back to chapter or disabled action, never wrong game.

## 5. Integration architecture

- Add a Replay entry in Epilogue's existing navigation or contextual action. Existing Story and Highlights link to current game event. No new canonical route or public lookup. Key replay state by gameId/publicRevision; preserve authorized pinned snapshot across rematch in same mounted session; reset cursor only on explicit change to another game. Closing replay returns to originating tab and focus. On refresh after rematch, history cannot be restored (14D out of scope).
- Reuse `RoleArt`, `ROLES`, `FACTION_LABEL`, `useTranslate`, `describeStoryFact`, `storyChapters`, current layout/Shared controls; avoid importing game engine into client replay. Add lazy import for replay view on first use; baseline gameplay JS should not load it. CSS scoped to replay; do not change shell of live game.
- Split projection, transport hook, table/seat components, event inspector, accessible list, and presentation shell. All timers disposed on unmount/game change, no polling or API mutation. Do not serialize replay state to browser storage or logs. No analytics of secret facts; no token/recovery/room-code in new UI. Same publication gate for all entry points; disabled/unavailable on preview and legacy. Show nonfatal fallback to existing 14B for invalid data.

## 6. Unknown–Unknown / test matrix

Audit all 11 handoff fixtures and add synthetic edge fixtures when needed, labeled as synthetic. Tests should assert semantics not just screenshot. `identityChanges` Drunk initial/effective distinction; `lifeCycle` death-revive-death backward and forward; `duskAndSubstitution` selection/substitution/schedule/death ordering; `doubleFace` hand order/no invented activation; `missing` setup/finish only and unknown historical fields; `legacy` no replay; `longNames` 20 seats, name-hidden modes; village/wolf/solo/cupid correct winner seats, dead winner, co-winner, draw (new fixture if absent). Add explicit holder absent/present, null vote vs tally zero vs null abstentions, two votes/day, unresolved vampire schedule, skipped phase, contradictory/missing transitions, unsafe names, 10k valid events, 30-night long fixture, viewport resize, hidden tab, rapid seek, rematch and loss of in-session snapshot after reload. Check no false winner classification based on faction. Do not represent commit ordering as table chronology, especially multiple effects in same resolution.

## 7. Acceptance criteria (24)

| ID | Evidence required |
|---|---|
| C01 | Authorized published snapshot only; preview rejected in host/player/shared and direct UI entry |
| C02 | Legacy/invalid/unsupported V1 fallback; no crash, no replay claim |
| C03 | All 11 fixtures validated against expected eligibility and modeled deterministically |
| C04 | Same sequence produces same projection via forward/back/scrub/restart; no mutation |
| C05 | Assigned vs effective identity (Drunk, Doppelgänger, Cursed, Vampire); no final-state backfill |
| C06 | Life unknown/last observed/final states; death-revive-death; conflicting facts flagged |
| C07 | Final roster/winner seats authoritative, including dead/solo/couple/co-winner/draw |
| C08 | Target and outcome separate; no inferred actor or causality |
| C09 | Investigation and all knowledgeVerdict variants show historical result and optional holder |
| C10 | Vampire schedule/resolution, unresolved cases and actual death separate |
| C11 | Martyr, Hunter, immunity, lovers and delayed effects correctly described |
| C12 | Two votes/day, aggregate tally, nullable abstentions and no voter identity guesses |
| C13 | Double Face ordered hands without invented effective activation |
| C14 | Missing evidence visibly marked; no fake events, chapter or time |
| C15 | Previous/Next, chapter and scrub; no off-by-one; all explicit anchors valid |
| C16 | Play/Pause/speed, manual seek/hidden-tab/unmount cleanup; no loop or forced rematch |
| C17 | Story/Highlights links select exact event, return with focus restored |
| C18 | Pinned authorized snapshot survives in-session rematch; no old/new game mixing; refresh caveat |
| C19 | Personal mobile/desktop and 3–20 seat layouts; text zoom, landscape, long names, touch sizes |
| C20 | Shared mode fullscreen/fallback, anonymized labels/DOM/aria/event text and no host controls |
| C21 | Keyboard, list alternative, focus, reduced motion, screen reader testing; physical gaps report PARTIAL |
| C22 | VI/EN, role labels, safe text rendering; no credentials or new network requests/storage |
| C23 | Performance comparison against final 14B HEAD: same production/cache conditions, no meaningful live-play regression; 20 seats/30 nights and 10k fact stress test; report actual numbers |
| C24 | Full unit/API/security/reliability/production E2E on final revision, evidence/verification and handoff |

Proposed measurable targets (not measured facts): manual seek click-to-paint p95 ≤100 ms in documented reference browser for 20 seats/30 nights, stress 10k no freeze or unbounded memory/timers, zero replay requests after authorized data/artwork available, no added initial gameplay replay chunk; compare compressed bytes/cold/warm cache and report device/network/measurement protocol. Do not hide regression by changing baseline or only measuring dev. Physical TV/screen reader and real playtest may stay PARTIAL under SPEC-13, never fabricate PASS.

## 8. Delivery phases

0. Audit + merge gate + baseline. 1. Pure model/projection and evidence tests. 2. Fixture-only UX prototype A circular table vs B compact grid, use same data; select responsive variants, not two themes. 3. Personal replay + Story/Highlight anchors. 4. Shared mode + accessibility/privacy/lifecycle. 5. Performance, regression, polish and verification.

## 9. Definition of Done / handoff

Create `Spec/spec-14c-verification.md` and record source revision, baseline, 24 acceptance rows with reproducible command/output/screenshot, remaining gaps, event coverage, design choices, unknown–unknown, benchmark and security checks. Add replay unit and browser regression to standard scripts; rerun full production E2E after final change. Separate source/evidence using package script. Update SPEC-13 plan for TV/mobile/real users. Handoff replay adapter for future 14D without import/store API in this scope. Do not mark COMPLETE if any required acceptance unmet; report partial and independent release gates. No deploy.
