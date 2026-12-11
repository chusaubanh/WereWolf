# SPEC-10A phase A audit (HEAD d1f16c9, branch spec-10a)

## Baseline (all against dev server 127.0.0.1:3000, build route table from `npm run build`)
- `npx tsc --noEmit`: exit 0.
- `npm test`: 8 PASS lines (deck, manual, console matrix, hud, rate limit, recovery, backoff, telemetry); `.handoff/spec10a-baseline-unit.txt`.
- `npm run build`: exit 0, 71 static pages. `.handoff/spec10a-build-before.txt`. Route markers before: `/about ○`, `/decks ○`, `/decks/[id] ●` (classic, expanded, double-face), `/features ○`, `/how-to-play ○`, `/roles/[id] ●` (53), `/support ○`, `/play ○`, `/ ○`; `/api/room`, `/host/[code]`, `/p/[code]` are `ƒ`.
- `npm run test:e2e`: EXIT 0, 13 distinct PASS lines (`.handoff/spec10a-baseline-e2e-pass.txt`, full log `spec10a-e2e-before.txt`), including `PASS: decks, deck/role detail + 404, archive filters and query, about factions, tutorial, support, English, overflow` (pages-browser).
- Screenshots: `screenshots/spec10a/before/` (features, features?faction=village, decks/classic, roles/seer at 390 and 1440; gitignored).
- Perf (production build, `next start -p 3100`, Chromium, 3 runs median): `.handoff/spec10a-perf-baseline.json`. LCP is 124-220 ms on localhost (not meaningful as an absolute number, only for before/after), CLS <= 0.016, JS 260-274 KB, images 0.72-2.2 MB, 56-103 requests.

## RoleCard callsites (all 3 are in `(info)`)
1. `components/InfoPages.tsx` RolesPage (`/features`): h2 heading, faction badge, first 4 eager. Order = filtered `ROLE_ORDER`. Opt-in to overlay, snapshot = filtered `roles`.
2. `components/DeckShowcase.tsx` DeckDetail (`/decks/[id]`): order `deck.roles`. Opt-in, snapshot = `deck.roles`.
3. `components/RoleDetail.tsx` related (<= 4 same team). Overlay: replace within the same overlay. Full page variant: must NOT be intercepted.

## Every `/roles/` link
- RoleCard x3 above.
- `components/InfoPages.tsx:41` FactionExplorer on `/about`: `Link` to `/roles/<id>`. Would be intercepted. Decision: plain `<a>` (full navigation).
- `components/home/HomeSections.tsx:58,81`: `MoreLink` (next/link) on `/` which is outside `(info)`. Interception from `/` to be tested; if the overlay or a broken page appears, switch to `<a>`.
- `app/sitemap.ts`, `lib/roles.ts` (art path), `app/p/[code]/page.tsx` (card back image): not links.
- SiteNav has no `/roles/` link.

## Routing decision
Parallel `@modal` slot in `app/(info)` + `(.)roles/[id]` intercept + `[...catchAll]` null + `default.tsx` null, as the spec suggests. A client `InspectionProvider` in the `(info)` layout holds the browse session (ordered ids, source href, opener card, pushed flag, last in-list id). Outcomes of risks 1-8 are appended below after Phase B and C.

## Outcomes (after B and C)
1. Static rendering: build route table unchanged (all info pages ○, /decks/[id] and /roles/[id] ●; /api/room, /host, /p stay ƒ). `/(.)roles/[id]` appears as an extra SSG row (generateStaticParams).
2. `@modal/default.tsx` (null) added. `(info)` children needs no default.tsx: adding none keeps `/zzz` and `/roles/nope` at HTTP 404 (tested).
3. Closing on navigation: the documented `[...catchAll]` slot page was TRIED and REJECTED. In `next dev` it made `/play`, `/support`, `/host/ABCD` answer 404 (routes not yet compiled lose to the catch-all); production was fine. Replaced by `ModalSlot` (Inspection.tsx) which renders the slot only when `usePathname()` starts with `/roles/`. Tested: deck chip, `router.push('/about')`, Back/Forward, bad id soft nav, no ghost overlay, scroll lock released.
4. Session context in the `(info)` layout (InspectionProvider): ids snapshot, sourceHref, opener card, last in-list id. Kept in memory after close, so Back then Forward reopens with Prev/Next. After a reload the overlay has no session: it shows without counter and Prev/Next, and Close pushes `/features` (decision; Forward-after-reload is the only way to get there). Never localStorage/sessionStorage.
5. `history.replaceState(null, ...)`: the no-op write at mount (same URL) broke Back out of the overlay (URL changed, overlay stayed). Fix: write only when the URL differs, and only while `location.pathname === "/features"`. Real filter writes + open + Back + Forward tested OK.
6. History: open = one push (Link, scroll=false); Prev/Next/related/back-to-card = `router.replace`; close = `router.back()` when a session exists, else `router.push("/features")`. Tested: history.length +1 after open and unchanged after 8 Prev/Next, one Back returns, Forward reopens card 5/53.
7. Interception reaches every soft nav to `/roles/*` from `(info)` AND from `/` (shown: overlay over an empty page). Decisions: RoleCard outside an opted-in list renders a plain `<a>`; FactionExplorer links (/about) are `<a>`; `MoreLink` renders `<a>` for `/roles/*` (home page); related cards on the full role page are plain anchors (hard load); related cards inside the overlay use `Link replace`. Modifier clicks (Ctrl/Meta/Shift) tested: new tab, source page untouched.
8. `Art` is remounted with `key={id}` in RoleView (page and modal): broken-art state no longer leaks; tested broken -> good -> broken.
