# SPEC-10 verification log

## A. Baseline (before any SPEC-10 changes)

### Screenshots
`screenshots/spec10/before/{home,about,decks,features,how-to-play,support,play}-{desktop,mobile}.png` (1440 and 390). On every route: no horizontal overflow, no console errors and no 4xx responses.

### Lighthouse baseline
Setup: production build (`next start` on 127.0.0.1:3300), Lighthouse 13.7.0 with its default mobile profile (simulated throttling), Playwright Chromium headless. Each page was run 3 times and the median is reported. The test machine is localhost, so the numbers are good for comparing before and after but say nothing about real-world field performance.

| Route | Performance | Accessibility | LCP | CLS |
|---|---|---|---|---|
| / | 76 | 100 | 5.0 s | 0 |
| /about | 90 | 100 | 3.5 s | 0 |
| /decks | 81 | 100 | 5.0 s | 0 |
| /features | 99 | 100 | 0.9 s | 0.001 |
| /how-to-play | 99 | 100 | 0.9 s | 0 |
| /support | 97 | 100 | 2.3 s | 0 |

The baseline already misses the LCP ≤ 2.5 s target on `/`, `/about` and `/decks`.

## After: verification results (2026-12-09)

### Lighthouse after
Same setup as the baseline: production build, Lighthouse 13.7.0 mobile, median of 3 runs. Measured after the `next/image` fix and before the final hero alignment, which only changed layout CSS.

| Route | Perf before → after | A11y | LCP before → after | CLS |
|---|---|---|---|---|
| / | 76 → 82 (80–99 across runs) | 100 | 5.0 s → 0.9 s | 0 |
| /about | 90 → 98 | 100 | 3.5 s → 1.7 s | 0 |
| /decks | 81 → 96 | 100 | 5.0 s → 2.6 s | 0 |
| /decks/classic | new → 96 | 100 | 2.6 s | 0 |
| /features | 99 → 99 | 100 | 0.9 s → 1.3 s | 0.001 |
| /roles/witch | new → 96 | 100 | 2.0 s | 0 |
| /how-to-play | 99 → 97 | 100 | 0.9 s → 0.9 s | 0 |
| /support | 97 → 94 | 100 | 2.3 s → 2.3 s | 0 |

/decks and /decks/classic are 0.1 s over the 2.5 s LCP target; their LCP is the preloaded key visual.

### Tests
- `npx tsc --noEmit`: clean.
- `npm test`: exit 0.
- `npm run build`: exit 0, 71 prerendered pages, with /decks/[id] and /roles/[id] as SSG plus sitemap.xml.
- `WEREWOLF_TEST_URL=http://127.0.0.1:3000 npm run test:e2e`: all 8 suites PASS. These are e2e, site, deck-browser, manual-day-browser, double-face-browser, manual-console-browser, home-browser (new) and pages-browser (new).
- Earlier in the day the full suite also passed twice on freshly started dev servers.

### Checklist (§13)
- PASS: A01, A02, A03, A04, A05, A06, A07, A08, A09, A10, A11, A12 and A13; B02, B04, B05, B06 and B07 (automated checks plus screenshot review); C01, C02, C03, C04, C05, C06 (existing e2e: create, join, deal, run, recap, rematch) and C08 (sitemap, metadata, 53+3 detail routes return 200, no image 4xx).
- PASS with owner review: B01 and B03. The homepage direction was approved by the owner, and the hero alignment was fixed after owner feedback.
- PARTIAL: C07. Before/after numbers exist; 2 routes are 0.1 s over the LCP target.
- D01–D05: covered by this file, `Spec/artwork-spec10.md`, `screenshots/spec10/{before,after}` and the zip package.

### NOT RUN
- `tests/cloudflare-v2.mjs` against a Durable Object build, for SPEC-10.
- Manual screen reader pass.
- Lighthouse after the final hero alignment, which was a CSS-only change.

### Deviations from the spec (owner-approved or data-driven)
- No GitHub links on the site. This was the owner's decision on 2026-12-09, and tests assert it.
- Deck CTA goes to `/play#host` with a "choose this deck in the lobby" note, because `/play` has no deck preselect parameter. The API is unchanged.
- The role detail page has no win-condition section, because the registry has no such field. Faction goals come from `GENERAL_RULES`.
- The English nav label for "Nhân vật" is "Roles", because an existing test relies on that key.
- Display headings use a system serif stack (Iowan, Palatino, Georgia), since only Manrope is loaded.
- The Game Master screenshots on /about and /how-to-play show the English UI, and are labelled as such. No player-side screenshot exists yet.
- The README lobby screenshots show a local URL.
- Every deck is shown as playable. The registry has no "playable" flag, and all 3 decks work today.

### Status
SPEC-10 stays **OPEN** until the NOT RUN items are done.
