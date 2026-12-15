# WereWolf — SPEC-12: Game Master UX Refinement

**Status:** Proposed / implementation contract — 11/12/2026\
**Baseline inspected:** `ma-soi-spec-10b-20261211.zip` (snapshot after SPEC-10B; verify actual HEAD before coding).\
**Scope:** Host / Manual V2, night and day operation, responsive layout, interaction and targeted component extraction. UI VI/EN.\
**Dependency:** SPEC-09 console and SPEC-11 security/reliability contracts. SPEC-12 must not silently close either SPEC.

> Quản trò điều khiển câu chuyện. Công nghệ giảm gánh nặng thao tác và ghi nhớ, không thay thế tương tác tại bàn.

## 1. Goal and non-goals

Improve the existing console instead of creating another gameplay mode. The primary task is a host using one hand on a phone while watching and speaking to players. Keep the desktop console useful. Prioritize clarity, correct resolution, recoverability and privacy over decorative motion or a hard tap-count target.

- Common single-target night action: select an eligible seat directly (record), receive the server-confirmed private result, then acknowledge the call (normally two taps). No extra generic confirmation and no automatic acknowledgment before the host finishes the spoken call.
- Keep the current character, progress, next required action and save/connection status clear. Place relevant targets and actions within reach.
- Reduce vertical scrolling in normal cases; allow intentional scrolling for long names, small viewports, large text and complex abilities. Never shrink touch controls just to meet a screen-fit metric.
- Preserve all existing roles, rulesets, review/publish, correction, fake wake, triggers, recovery, accessibility and VI/EN.
- No new guided mode, autonomous host, voice/rung/audio by default, LLM, workshop, matchmaking, Village View, automatic turn timers, new monetization, deck rules, artwork redesign or backend migration. Do not revive legacy control paths for new rooms. No unrequested production deployment.

## 2. Source audit and integration map

These observations come from static inspection of the supplied ZIP, not a new browser test. Verify selectors, functions and current behavior against HEAD.

| File | Current responsibility / direction |
|---|---|
| `components/NightConsole.tsx` | `NightConsole`, `ActiveRole`, `ConsoleTargets`: already has artwork, call, reminder, private feedback, resources, correction reason, abilities and direct target record. Refine composition rather than rebuild. |
| `app/console.css` | Three columns desktop, horizontally scrolling timeline <=800px, one column <=540px, 3-column targets and 192px banner on phone. Acknowledgment is inside role article above target board; footer is preview. Reorganize to keep primary control near targets and thumb. |
| `components/ManualHost.tsx` | Tabs play/seats/log/rules, night preview and publish, day/Hunter delegation, private role roster, override. Preserve these flows and revision binding. |
| `components/ManualDay.tsx` | Existing day/hunter save, preview, publish. Audit day-specific constraints and preserve them. |
| `components/GameHud.tsx` | `GameHud`, `SaveStatus`, `ConnectionStatus` already communicate phase, life, connection and save. Reuse, do not create competing status. Player HUD must not regress. |
| `app/host/[code]/page.tsx` | `HostPage`, manual mutation, recovery, polling, private state invalidation and legacy controls. `sendConsole` uses gameNo/gameRevision/draftRevision/opId and retry; manualInFlight guards overlap. Preserve semantics when extracting hooks. |
| `lib/manual-console.ts` | `ConsoleCommand`, `ConsoleProjection`, `manualConsole`, `applyConsoleCommand`; authoritative cursor, steps, called/eligibility/decision, feedback, correction, resources. Keep rule decisions out of layout. |
| `lib/manual.ts`, `lib/manual-day.ts`, `lib/game.ts`, `lib/roles.ts`, `lib/recap.ts` | Authoritative rules and resolution. Change only for proven bugs within agreed scope, with separate regression tests. |
| `lib/client.ts`, `components/HostAccess.tsx`, `components/RecoverHost.tsx`, `components/RecoveryPanel.tsx` | Existing recovery, token handling, sync. No new private persistence or offline mutations. |
| `Spec/role-ability-matrix.md`, `Spec/spec-09-verification.md`, `Spec/spec-11-verification.md`, `Spec/double-face-rules.md` | Coverage and limitations. Respect approved rules only. |

SPEC-09 evidence notes: real-table acceptance not yet run, Redis E2E not verified there, partial multi-target picks are local until committed, some table-managed rules remain manual, and unresolved Double Face wolf count/Scapegoat questions were recorded. Do not reinterpret or close those items in SPEC-12; check whether HEAD has subsequent owner approvals. Do not expand the scope of rules automatically.

## 3. Work plan / baseline

1. Read AGENTS.md and the installed Next.js guide as required, design tokens, all related SPECs and verification reports. Use CodeGraph or Graphify if already configured; no new indexing service required.
2. Run baseline unit, type check, build and browser scenarios; identify existing failures explicitly. Record mobile screenshots/videos (synthetic players), viewport sizes, tap counts and scroll distances for common night actions, Witch, ordered/multi-target, fake wake, day and Hunter. Use the same fixtures after changes.
3. Prototype 2 compact host layouts on actual artwork and data at 360×640 and 390×844, plus 20-seat case. Prefer one progressive-disclosure layout rather than two parallel stateful UIs. Evaluate reachability, glanceability and long content. Document why selected.
4. Implement night focus shell and targets first, day/Hunter and review second, privacy/recovery/accessibility third, targeted refactor and verification last. Keep each change independently testable.

## 4. UX architecture

### 4.1 Mobile focus-first default

```text
┌──────────────────────────────┐
│ Đêm 2 · 13/15 sống · Đã lưu │  existing compact HUD
│ 3/5 · Tiên tri · [Lịch gọi] │  progress + explicit timeline access
├──────────────────────────────┤
│ [art] TIÊN TRI              │  compact identity + holder seat/name
│ Chọn một người để kiểm tra  │  actionable instruction
│ [Lời dẫn] [Chi tiết]         │  existing script/reminder disclosure
├──────────────────────────────┤
│ Chọn mục tiêu                │
│ [01] [02] [03] [04]          │  adapt grid width; names and statuses
│ [05] [06] [07] [08]          │
│ ...                          │
│ Kết quả riêng · Ghế 07       │  server-confirmed; host-only
├──────────────────────────────┤
│ [Thao tác phụ] [Hoàn tất →] │  contextual safe-area action dock
└──────────────────────────────┘
```

Wireframe is conceptual, not rigid pixel specification. Use existing Gothic Medieval UI, tokens and assets. No new dashboard brand. Collapse full timeline into progress + explicit disclosure on small screens; keep all steps accessible, including corrections and fake wakes. Current/remaining/completed/needs-review states must reflect server projection, not a UI counter. Distinguish active cursor from completed count and recorded-but-not-called.

Artwork compact (roughly 72–100 px wide as a starting point); maintain aspect ratio, no essential content in artwork. Show role and holders, and context-specific instruction. Call text available with one tap; show by default for first-use if useful, allow experienced host to collapse; don't create a second gameplay mode. Prefer a single main vertical scroll region; avoid nested vertical scrolling or awkward trapped sheets. Use safe-area-aware sticky dock; verify actual iOS/Android viewport changes, keyboard and zoom. Reserve padding so last target/feedback cannot hide under dock. If sticky implementation cannot fit, fall back to ordinary accessible flow.

Keep tabs (Điều hành/Bàn chơi & Vai/Nhật ký/Luật) accessible, without discarding a recorded decision on switching. Avoid exposing role data on player routes. Desktop retains useful timeline/role/target columns, tablet adapts naturally; shared components and state.

### 4.2 Contextual action dock

One primary action per state, not the same button always. `record` (where target selection itself records) does not require a redundant dock click. `acknowledge` is enabled only under existing server-derived conditions; not automatic. Feedback must be visibly available before acknowledging. `decline`, `undo`, correction and preview remain explicit. Review and publish remain separate, unmistakable stages; publishing never occurs from merely selecting a seat or closing a sheet.

| Situation | Primary UX |
|---|---|
| Eligible target action pending | Tap valid target; prompt if multi/ordered selection not complete |
| Recorded/declined and ready to call complete | Hoàn tất lượt, after private result as applicable |
| No-action / fake wake | Explicit acknowledgment, no invented target |
| Multiple abilities / consumables | Select ability as existing rules allow; distinguish reserved/used/available |
| Needs review / correction | Show warning and explicit existing correction path |
| All calls complete | Xem trước kết quả; earlier preview with incomplete warning remains possible |
| Night preview | Return/edit or distinct publish; preserve preview revision |
| Day / Hunter | Phase-appropriate existing save/review/publish; no auto votes or shots |
| Offline/unknown/conflict/revoked | Lock actions according to current controller; retry/resync or recovery guidance |

Disable actions during mutations and retain the correct authoritative cursor on success. No optimistic advancement or guessed results. Don't label a state saved if only local. A retry reuses original opId and revision payload according to SPEC-11. On authority loss clear private view immediately. On refresh/resume/transfer the server projection wins; local incomplete selections may be discarded with a clear notice, not silently committed.

## 5. Smart Player Board

- Stable seat-number order; no reordering by eligibility or selection. Show seat number, name (long names wrap/truncate with accessible full label), alive/dead, selected and invalid reason. Avoid color-only status; selected distinct from saved target. Keep seat identities unambiguous even with duplicate names.
- Responsive 3/4 columns or 5 when actual space permits minimum 44×44 CSS px plus gaps, legible text and full names as accessible labels. On 20-seat/small screens scroll intentionally instead of shrinking controls. Keep primary action accessible. All seats remain available to inspect, even when disabled/no-target.
- `ability.targets` and server eligibility are source of truth. Dead seats can be eligible in certain rules; do not globally disable them. Existing disabled reason must remain discoverable for keyboard/touch, not only hover tooltip. No client reimplementation of target constraints.
- Multi-target: display ordered picks and min/max when relevant; preserve existing auto-record-at-max and explicit submit for valid variable counts if applicable. Test repeated taps, changing ability and stale local picks when authoritative revision changes. Confirm the distinction between local selection and recorded decision. Never carry picks into a different instance or game.
- No drag-rearrangement, circular seat layout, or physical seat remapping in v1. Assess these separately after playtesting if needed.

## 6. Storyteller and mistake handling

Reuse `step.call`, `step.reminder`, feedback, correction and rules text. Don't generate fictional rules or announce private engine truth automatically. Show "Báo cho người chơi" only where projection says immediate; keep actual role/faction private and collapsed. Deferred result is a draft, not a public event. Fake wake retains the existing call schedule and explicit acknowledgment; do not reveal presence/absence through automatic skipping, sound or timing. No automated voice or haptic feedback.

Before commitment, local selection may be cleared. After recording, use current undo/decline/record mechanisms. After immediate private result or called step, retain reason requirements, correction history and dependent-review invalidation. Spoken information cannot be undone: warn plainly before a correction that may require telling the table. After public publish, no general rollback; use approved existing override flow with reason and preview only where legal. Never invent hidden mutations, restore stale snapshots or expose internal correction logs publicly.

Night preview: distinguish predicted deaths, private events and public announcement; maintain explicit review/publish with exact revision. If publish fails/unknown, do not show success or discard necessary retry context; resync and determine committed outcome using existing receipts. Verify `ManualHost` preview lifecycle against new UI (current handler clears local review after awaiting a void-returning publish callback; investigate failure behavior, fix only with tests). Day review and Hunter interruption keep their existing contracts; no automatic skip if a player has to leave.

## 7. Component and state boundaries

Extract only what makes changes safer; illustrative names, adapt to HEAD:

- `NightConsole` as composition; `NightTimeline`, `ActiveRoleSummary`, `AbilityControls`, `ConsoleTargets`, `PrivateFeedback`, `ConsoleActionDock` as focused components or modules. Maintain a single action owner and single local selection state per step. Prefer lifting state to an appropriate existing owner rather than duplicating it for dock and board.
- Keep `ManualHost` as phase/tab orchestrator; extract night review and override/roster if helpful. Reuse `ManualDay`, avoid wholesale rewriting.
- If extracting host controller, isolate transport/session, authoritative projection and mutation callbacks incrementally, with tests before/after. Preserve ordering, aborts, in-flight locks, revision checks, idempotency, polling, reconnect, authority revocation and data clearing. Do not refactor API or legacy branches merely for line count.
- Keep business rules in `lib/*`; do not infer `called`, winner, role power, public/private status or next actor from UI visibility. No API changes expected; if unavoidable, document why, compatibility, schema migrations and privacy tests before implementing.
- No additional secret storage, analytics payloads, URLs or browser logs. Synthetic fixture screenshots only; don't commit tokens, real names or DB data. No new heavy dependencies.

## 8. Acceptance matrix

Use existing `tests/manual-console.test.ts`, `tests/manual-console-browser.mjs`, `tests/manual-day-browser.mjs`, `tests/double-face-browser.mjs`, `tests/recovery-browser.mjs`, `tests/reliability-browser.mjs`, `tests/e2e.mjs`, security/recovery API tests and relevant Cloudflare tests; extend tests in place or create focused spec-12 tests integrated into CI. Preserve existing semantic selectors where practical. No brittle time sleeps for synchronization.

| ID | Scenario | Required evidence |
|---|---|---|
| UX01 | Seer/Guard normal single target | Direct record, correct feedback, explicit acknowledge; normally 2 taps excluding opening optional help; no unnecessary confirmation |
| UX02 | Pack/first-night/special schedule | No changed actor or skipped call; timeline matches projection |
| UX03 | Witch | Reserve each available potion independently; undo/decline, exhausted case; no accidental overwrite/consumption |
| UX04 | Multi/ordered/variable targets | Correct min/max/order; local vs saved state, ability switch, double tap |
| UX05 | Fake wake/no-target/dead/exhausted/suppressed | Keep schedule and explicit call; dead eligible exception honored |
| UX06 | Immediate feedback/correction | Reason required and dependent review flagged; stale verdict not presented as current |
| UX07 | Day votes/second vote/Hunter chain | Existing constraints, preview/publish, interruptions preserved |
| UX08 | Preview/publish | Revision invalidation, incomplete warning, failure, retry, no unintended publish |
| UX09 | Offline/reconnect/503/lost response | Lock unsafe actions, retain correct retry payload, no duplicates or false success |
| UX10 | Conflict/two tabs/recovery/transfer | Authoritative state wins, old host revoked, private state cleared |
| UX11 | Reload/tab switch/rotation/rematch | Correct cursor, state and game identity; no leakage of old picks |
| UX12 | 3/7/9/15/20 seats | Only supported counts per ruleset; no inaccessible targets, no overlap or horizontal page overflow |
| UX13 | 360×640, 390×844, 412×915, 768×1024, 1280×720, 1440×900 | Before/after screenshots for night, day, review and 20 seats; landscape and keyboard case |
| UX14 | VI/EN, long names, duplicate names, large text | No clipping critical content; translations; correct accessible labels |
| UX15 | Keyboard/screen reader/reduced motion | Logical focus order, live feedback, status non-color, target >=44px, Escape for any disclosure dialog |
| UX16 | Public/private separation | Raw player API/WS payloads and DOM show no other roles, host drafts, private feedback, correction history or credentials |
| UX17 | Performance | Same fixtures/network/cache profile; JS transfer, render/interaction timings, request counts and host mutation latency compared to baseline; explain regressions |
| UX18 | Classic, Expanded, Double Face and rematch | Existing rules and all prior test suites pass; no new unsupported role combination |

## 9. Measurement and Definition of Done

Proposed targets, not measured claims:
- Two taps for common one-target record+acknowledge, measured after step displayed. Do not count/force complex decisions to fit the same target. No regression in mutation request count for standard step.
- On 390×844 typical 7–9 seat single-target step, role identity, targets, feedback and primary action available without routine page scrolling when content fits; no clipping or tiny controls. At 15–20 seats, reduce measured scroll distance relative to baseline; action accessible while scrolling. Report actual results, not pass by declaration.
- No new horizontal page overflow at tested sizes, no important controls hidden by dock/safe area, minimum 44×44 interactive target where applicable.
- No significant UI performance regression; compare identical build/browser/profile at least 5 runs, report median and spread; propose investigation if median response-to-visible-feedback or JS transfer increases >10% on same test setup (not a hard guarantee on network). Preserve SPEC-11's latency and recovery thresholds separately, including production gates not yet met.
- No change to rule semantics, privacy contract, security guarantees, canonical marketing/character pages or player UX. Regression tests pass.
- Run `npm test`, `npx tsc --noEmit -p .`, `npm run build`, `npm run test:e2e`, relevant security/load/Cloudflare checks. If environment cannot execute tests, label NOT RUN and reason; don't imply pass. Use test backend or authorized staging; no unsanctioned production load test/deploy.
- Human walkthrough with small and large table fixtures, ideally host experienced and host new; measure glance/time/taps and ask whether information was easy to find. Full real-table validation stays SPEC-13. If no human evidence, clearly mark remaining acceptance and distinguish automated implementation from real usability validation.

Create `Spec/spec-12-verification.md` with status, commit, baseline vs after metrics, viewport screenshots, test commands/output, role cases, decisions/deviations, unknown-unknown findings, blockers, and checklist UX01–18 (PASS/FAIL/NOT RUN). Record owner approvals for any scope changes. Don't mark COMPLETE while mandatory gates remain unverified. Do not silently close SPEC-09/11/13.

## 10. Unknown-unknown discovery prompts

Before finalizing, exercise: mobile address bar/keyboard changing viewport; very short phone, landscape, 200% text; long/duplicate names; screen brightness and shoulder surfing; slow server response during script; selected target dies/changes legality; delayed responses out of order; partial multi-pick followed by transfer; one host opens two tabs; correction after spoken Seer feedback; Witch reserve then skip; zero eligible targets and fake wake timing; ordered target where seat ordering matters; role conversion/suppression; pending Hunter while night publication settles; stale night/day preview; browser back during mutation; accidental rematch; no connectivity then return; private stale UI after revoke. Add test cases for additional discoveries instead of guessing rules.

## 11. Handoff

Keep SPEC-12 focused. Prefer clear controls over spectacular visuals. Do not add optional features solely to demonstrate Agent capability. Final package excludes .git, .wrangler, local DB, secrets, caches, build outputs and dependencies; preserve working originals. Report actual tested scope and residual risks to owner before any deployment.
