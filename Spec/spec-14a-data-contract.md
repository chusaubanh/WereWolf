# SPEC-14A · Chronicle V1 data contract

This contract describes the current room API and the input for SPEC-14B–14E. The [minimal synthetic example](fixtures/chronicle-v1.json) and [handoff fixture collection](fixtures/chronicle-v1-handoff.json) contain generated data only.

## Publication and consumer rules

| API field | Value | Eligibility |
|---|---|---|
| `finishReview` | Recap with `publication: "preview"` | Current host with `game=1`. Await server confirmation. |
| `finished` | `schemaVersion: 1`, `publication: "published"`, frozen recap | Current host with `game=1` or a seated participant in that game after the finish CAS. |
| `finished` | `publication: "legacy"`, compatible recap | Existing recap display. Archive and export must consider this ineligible. |

`isPublishedChronicle` checks structure. The caller must obtain a snapshot from an authorized server response. Passing validation cannot establish who produced imported data or who can access history. `gameId` is an opaque UUID, not a lookup key or permission. Rematch and reset clear the active room snapshot. A consumer retaining an authorized copy still has the original immutable snapshot. No server history endpoint exists.

## Fields and evidence

- `gameId`, `gameNo`, `publicRevision` identify the publication. On successful deal, the server stores the ID and `startedAt` in the same CAS as the roles. The authorized deal receipt returns the same ID and start time on retry. `publishedAt` is the server time captured for the accepted finish.
- `events[].id` is `${gameId}:${sequence}`. Sequence is one-based and orders committed facts. Events from one resolution do not establish the exact order of activity at the table. `phase` is setup, night/day with its number, or finish.
- `nightAction` and `ultimateAction` record a choice or recorded use. `nightOutcome` records an effect the engine explicitly returned. `identityChange` captures the observed effective role and faction before/after a commit, with a source but no causal inference. Intermediate states inside one engine resolution may be unobserved. `investigation` records the verdict acknowledged in the console at that time. `holder` exists only for a uniquely identified holder. It does not prove that feedback was spoken or heard.
- `knowledgeVerdict` extends acknowledged verdicts for Beholder (`seerSeat: number | null`), Insomniac (`neighborAwake: boolean`, based on recorded and eligible adjacent calls), Mystic Seer (`seat`, `observedRole`), Aura Seer (`seat`, `special`) and P.I. (`seat`, `hasWolf`). The last acknowledged result is frozen. Unknown or stale verdicts are omitted. The absence of a fact is never a negative verdict.
- Vampire uses `ultimateAction` for the target choice, `vampireScheduled` for the committed night schedule, and `vampireResolved` when the engine consumes that schedule at dusk. Its outcome is `died` or `noDeath` for that seat. A schedule may remain unresolved when the game ends. Any deaths, including cascades, remain separate facts. Martyr uses the committed `vote` for the original choice, `martyrSubstitution` for the accepted intervention (`condemnedSeat`, `martyrSeat`), and a separate `death` for the actual result. Hunter delays and second-vote pauses retain their original phases and do not produce early dusk facts.
- `voteIndex` is `1` or `2` for new day votes. Vote tally is aggregate. Null abstentions differ from zero. A vote target is not automatically a death. Existing hunter, couple, immunity, death and revive facts retain their meanings. The same seat can have two death events separated by a revival.
- `coverageDetail` declares evidence dimensions independently. Current V1 uses `partial` conservatively for chronology, life history, role history, effects and votes. Timing is complete only for valid server timestamps. `chronicleStatistics` returns observable counts with a `complete` flag, and duration is null when timing is unknown.
- Names and ordered Double Face hands are frozen at publication. The fixture uses generated names. Callers should render names as text and retain the published roster as authority if reconstructed statistics differ.

## Compatibility

The room keeps one committed story and a frozen recap. Old in-progress rooms without identity can finish with a compatible legacy recap. Legacy event IDs are `${gameNo}:${sequence}`. For a confirmed publication, GET validates every field in the stored recap, including same-version facts, references and private extra fields, and checks game identity, public revision and winner. A missing, incompatible or malformed snapshot produces a partial legacy view from the public finish state and final roster. A finish receipt retry uses the same projection. Validation is performed only for authorized finished-room responses and never rewrites storage. Missing or invalid start time never uses room creation time as a proxy.

V1 adds fact kinds without changing event IDs or replacing old kinds. Readers that work directly from the authorized API should tolerate unsupported event kinds in presentation. Older strict V1 validators reject the newer facts and cannot attest those snapshots. A mixed writer can commit a valid game transition without emitting the newer facts, so evidence coverage stays partial and missing results are never rebuilt. Keep writers on one revision when evaluating evidence coverage. The GET projection in `c7c927e` trusts stored V1 after checking metadata, so keep the read validation patch on every instance serving the API. The legacy Redis fallback, where configured, retains its existing lookup and expiration behavior. Room codes are reusable and are not game identifiers or historical lookup keys.

## Fixtures for consumers

The collection keys are `village`, `wolf`, `solo`, `cupid`, `doubleFace`, `identityChanges`, `lifeCycle`, `duskAndSubstitution`, `missing`, `legacy`, and `longNames`. The role-history fixture resolves Doppelgänger inheritance, a Cursed conversion and Drunk awakening across nights 1–3. The life-cycle fixture contains two deaths separated by a revival. The dusk fixture records Vampire and Martyr from the engine through publication. The missing-evidence fixture retains final state and a win with unknown historical coverage. The 20-seat fixture uses synthetic long names. Regenerate from the engine with `node --experimental-strip-types tests/fixtures/chronicle-fixtures.ts --write`.
