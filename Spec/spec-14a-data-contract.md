# SPEC-14A · Chronicle V1 data contract

This contract describes the current room API and the input for SPEC-14B–14E. [Synthetic fixture](fixtures/chronicle-v1.json).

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
- `voteIndex` is `1` or `2` for new day votes. Vote tally is aggregate. Null abstentions differ from zero. A vote target is not automatically a death. Existing hunter, couple, immunity, death and revive facts retain their meanings. The same seat can have two death events separated by a revival.
- `coverageDetail` declares evidence dimensions independently. Current V1 uses `partial` conservatively for chronology, life history, role history, effects and votes. Timing is complete only for valid server timestamps. `chronicleStatistics` returns observable counts with a `complete` flag, and duration is null when timing is unknown.
- Names and ordered Double Face hands are frozen at publication. The fixture uses generated names. Callers should render names as text and retain the published roster as authority if reconstructed statistics differ.

## Compatibility

The room keeps one committed story and a frozen recap. Old in-progress rooms without identity can finish with a compatible legacy recap without new identity or invented dates. When a verified publication has no readable snapshot, including a stored preview or unsupported schema, GET reconstructs the partial legacy view from public finish state and the final roster. It does not project facts from the unsupported snapshot. If a newly built recap cannot be promoted to V1, publish the compatible recap as partial. Missing or invalid start time never uses room creation time as a proxy. Changes to schema, authentication, retention and export policy need a separate compatibility decision.
