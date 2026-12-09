# SPEC-09 implementation and verification

## Baseline

The workspace was based on commit `fcc209e` with SPEC-08 changes already present. The baseline includes Classic, Expanded, both Double Face variants, 53 roles, and legacy Guided compatibility. The audit covered AGENTS.md, the installed Next.js guides, God View, SPEC-02, SPEC-03, SPEC-06, SPEC-07, SPEC-08, the role registry, the Manual V2 engine, room storage, and the regression suite. No CodeGraph or Graphify index or command was found.

Before editing, unit tests, TypeScript, the production build, browser regression tests and the Cloudflare V2 integration test passed.

## Implementation

- `lib/manual-console.ts` adapts the existing schedule, holder checks, target validation, and night resolver. It separates acknowledged calls, eligibility, decisions, and reviewed outcomes. The adapter handles fake wakes, the Witch's independent reservations, private verdicts, and dependency invalidation.
- `app/api/room/route.ts` exposes the console only on the host projection, validates commands with game and draft revisions, and commits changes through the existing compare-and-set boundary. A bounded, game-scoped receipt map rejects an operation ID reused for a different request. A retry after an ambiguous response first reloads the room and then uses the original operation ID.
- `components/NightConsole.tsx` provides a timeline, active role artwork, target board, ability controls, and private feedback. `components/ManualDay.tsx` uses the same target picker for direct execution and the Hunter decision. Votes, night effects, winner checks, publication, and rematch remain in Manual V2.
- Reviewed overrides carry a signed reference tied to the game and draft revisions. The old endpoint remains compatible for drafts that have not used the console. An acknowledged correction records its reason and previous verdict in the private audit trail. Corrections and fake calls are excluded from the public narrative.
- Older night drafts retain saved decisions and resources. An old recorded or unavailable marker does not establish that a call was acknowledged. Double Face derives abilities and eligible holders through the existing identity helpers.

## Evidence

| Requirement | Evidence |
|---|---|
| A01–A06 | Role/ability matrix, console unit tests, private Seer verdict and Witch resource browser scenario. The night adapter uses the existing guard, pack, and special-ability target constraints. |
| A07–A08 | Unit tests for fake wake, blocked pack, inherited Seer and post-death Ghost. The browser scenario revisits a dead Seer and an exhausted Witch on night two. |
| A09–A10 | Existing engine tests plus console tests for dependent saves, poison preservation, and pending Hunter. Browser evidence exercises the Hunter interruption. |
| A11–A12 | Correction unit tests, authenticated revision checks, signed overrides, lost-response browser scenario, duplicate receipt and stale revision checks. |
| A13 | Raw player response assertions and local Cloudflare Durable Object/WebSocket test. Private console writes produce no public notification. |
| A14, A17–A18 | Existing Manual V2, Classic/Expanded, Double Face and legacy Guided regression suite. The console has no new Guided controls. |
| A15 | Browser at 360, 390, 768, 1280 and 1440 px, including a 20-seat Vietnamese layout and a seven-seat English round. |
| A16 | [53-role matrix](role-ability-matrix.md) and an exact registry-to-matrix assertion. |

## Review session evidence

Commands run and results:

- `npx tsc --noEmit -p .` clean.
- `npm test`: 5 suites PASS (deck, guided, manual, console, hud). The console suite now includes English coverage of the console sources and of the host log and error text in `lib/manual.ts`, plus the Witch decline regression test.
- `tests/e2e.mjs`, `tests/site.mjs`, `tests/deck-browser.mjs`, `tests/manual-day-browser.mjs`, `tests/double-face-browser.mjs` and `tests/manual-console-browser.mjs` PASS against a fresh dev server.
- `npm run build` PASS (built with `NEXT_PUBLIC_WS_URL=ws://127.0.0.1:8790`).
- `tests/cloudflare-v2.mjs` PASS against `next start` wired to a local wrangler Durable Object worker on the current build: "PASS: V2 private drafts and review, minimal WebSocket invalidation, verified recap access and rematch".
- Console screenshots are regenerated in `screenshots/spec09`, including `02-witch-reserved-potions-desktop` and `08-witch-potion-used-desktop`. The browser suite asserts that, on night two, a Witch whose potions were used offers no ability choice, no confirm button and no selectable seat, and that both resources read "Used".

Independent privacy probe: after a recorded Seer verdict, 7 raw player GET payloads contained only `as`, `status`, `seatCount`, `gameNo`, `seats`, `mySeat`, `myName`, `publicState` and `myRole`. They contained no console, draft, verdict, receipts or other roles, and carried `Cache-Control: no-store`.

Defects found by review and fixed in this session:

- Witch "skip" kept the reserved potions, which were then consumed at publish. Declining now clears both reservations. A regression test was added and confirmed failing on the old code.
- The target board was empty on no-target and fake-wake steps. All seats now render with number, name and an alive/eliminated text marker, disabled with a stated reason.
- Untranslated English strings in the console, the Hunter card, the engine errors and the host log lines (now translated in the Game log tab).
- Redundant seat labels on Day and Hunter tiles.
- Double Face rules, per owner decision 09/12/2026: the Elder power-loss rule was removed (engine behavior kept) and Cupid with the lovers is presented as a third-party faction, never counted as Village. See [Double Face rules](double-face-rules.md).

Known English gap: free-text reasons and notes typed by the host are stored and shown as typed, and the correction audit line is not translated.

## Open verification and limitations

- No configured Redis REST test endpoint or local Redis runtime was available for an equivalent end-to-end run. The Redis adapter was audited and is unchanged. The local Cloudflare Durable Object run is the verified persistent backend.
- The console reuses the engine's pending-Hunter queue and existing recap facts. It does not add a generic persisted causal-event graph for every automatic effect. Some existing passive or table-managed rules still depend on the host, as documented in the matrix.
- Partial multi-target selection stays local until the full decision is recorded. Reload restores the saved cursor, decisions, verdicts, and reservations. The browser cannot retract a verdict the host already spoke aloud.
- Double Face wolf count (always 2) and the Scapegoat next-day-voters rule are awaiting owner approval.
- The validation uses automated browser sessions, including a full existing game/finish/rematch regression. A real-table acceptance session with people has yet to be evaluated.

SPEC-09 remains open pending the items above: the human live-table acceptance game (definition of done) has not been run, Redis was not exercised end to end, and the two Double Face rules are unapproved.
