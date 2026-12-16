import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { PublishedChronicleV1 } from "../lib/chronicle.ts";
import { posterSource, type PosterModel } from "../lib/share-recap/model.ts";
import { ROLES } from "../lib/roles.ts";

const f: Record<string, PublishedChronicleV1> = JSON.parse(readFileSync("Spec/fixtures/chronicle-v1-handoff.json", "utf8"));
assert.equal(Object.keys(f).length, 11);
for (const [key, snapshot] of Object.entries(f)) {
  for (const lang of ["vi", "en"] as const) {
    const source = posterSource(snapshot, lang, true);
    if (key === "legacy") { assert.equal(source, null); continue; }
    assert.ok(source);
    for (const format of ["feed", "story"] as const) {
      const seen: number[] = [];
      const last: PosterModel = source.project("cast", format, 99, false)!;
      assert.equal(last.page, last.pages);
      for (let index = 0; index < last.pages; index++) {
        const page: PosterModel | null = source.project("cast", format, index, false);
        assert.ok(page?.template === "cast" && page.watermark);
        for (const row of page.rows) {
          seen.push(row.seat);
          const p: PublishedChronicleV1["roster"][number] = snapshot.roster.find(p => p.seat === row.seat)!;
          assert.equal(row.role, p.finalRoleId);
          assert.equal(row.won, snapshot.winner.seats.includes(row.seat));
          assert.equal(row.hand.length, p.hand?.length ?? 0);
          if (lang === "vi") p.hand?.forEach((id, i) => assert.ok(row.hand[i].endsWith(ROLES[id].name)));
        }
      }
      assert.deepEqual(seen, snapshot.roster.map(p => p.seat).sort((a,b) => a-b));
      assert.ok(source.project("verdict", format, 0, false)?.watermark);
      source.moments.forEach((_, i) => assert.ok(source.project("legend", format, i, false)?.watermark));
      assert.equal(source.project("legend", format, source.moments.length, false), null);
    }
  }
}

const seed = structuredClone(f.identityChanges);
for (const invalid of [{ ...seed, publication: "preview" }, { ...seed, token: "secret" }, { ...seed, schemaVersion: 2 }, { ...seed, events: [] }])
  assert.equal(posterSource(invalid, "en", false), null);
seed.winner.reason = "SECRET";
seed.winner.label = "SECRET";
seed.events.at(-1)!.fact = { kind: "victory", label: "SECRET" };
seed.roster[0].displayName = "NAME\u202e\n👩‍🌾";
const privateSource = posterSource(seed, "en", false)!;
for (const template of ["cast", "verdict", "legend"] as const) {
  const model = privateSource.project(template, "story", 0, false);
  assert.ok(model);
  const data = JSON.stringify(model);
  assert.doesNotMatch(data, /NAME|SECRET|publicRevision|gameId|startedAt|eventId|displayName|token/);
  assert.ok(!data.includes(seed.gameId));
}
const named = JSON.stringify(privateSource.project("cast", "story", 0, true));
assert.match(named, /NAME.*👩‍🌾/);
assert.doesNotMatch(named, /SECRET|\u202e|\\n/);
seed.roster.forEach(p => p.displayName = "");
assert.equal(posterSource(seed, "vi", false)?.hasNames, false);
const verdict = (game: PublishedChronicleV1) => {
  const model = posterSource(game, "en", false)?.project("verdict", "feed", 0, false);
  assert.ok(model?.template === "verdict");
  return model.scene;
};
assert.equal(verdict(f.solo).title, "Independent victory");
seed.winner.faction = null;
seed.winner.seats = [];
assert.equal(verdict(seed).title, "Game result");
seed.winner.label = "Hòa. Không còn ai sống.";
seed.events.at(-1)!.fact = { kind: "victory", label: seed.winner.label };
seed.roster.forEach(p => p.status = "dead");
seed.stats.eliminated = seed.roster.length;
assert.equal(verdict(seed).title, "Draw");
seed.coverageDetail.chronology = "unknown";
seed.coverageDetail.timing = "unknown";
assert.deepEqual(verdict(seed).lines, ["7 players"]);
assert.ok(posterSource({ ...f.doubleFace, ruleset: "double-public-role" }, "vi", false));
assert.deepEqual(posterSource(f.identityChanges,"vi",false)?.illustration("legend",0), ["doppelganger","seer"]);
assert.deepEqual(posterSource(f.solo,"en",false)?.illustration("verdict",0), []);
assert.deepEqual(posterSource(f.wolf,"en",false)?.illustration("verdict",0), ["wolf"]);
assert.deepEqual(posterSource(f.lifeCycle,"en",false)?.illustration("legend",0), []);
assert.deepEqual(posterSource(f.duskAndSubstitution,"en",false)?.illustration("legend",1), ["vampire"]);
for (const [fact, expected] of [
  [{kind:"nightOutcome",outcome:"saved",seat:2}, ["witch"]],
  [{kind:"nightOutcome",outcome:"guarded",seat:2}, ["guard"]],
  [{kind:"hunter",seat:2}, ["hunter"]],
  [{kind:"specialOutcome",outcome:"biteDeferred",seat:2}, []],
] as const) {
  const sample = structuredClone(f.lifeCycle);
  sample.events = [sample.events[0], { ...sample.events[1], phase:{kind:"night" as const,n:1}, fact }, sample.events.at(-1)!]
    .map((event,i)=>({...event,sequence:i+1,id:sample.gameId+":"+(i+1)}));
  const art = posterSource(sample,"vi",false);
  assert.equal(art?.moments.length,1);
  assert.deepEqual(art?.illustration("legend",0),expected);
}
const large = structuredClone(f.longNames);
large.events = [large.events[0], ...Array.from({length:9998}, (_,i) => ({
  ...large.events[0], phase: { kind: "night" as const, n: 1 + Math.floor(i/334) }, fact: { kind: "morning" as const, deaths: 0 },
})), large.events.at(-1)!].map((e,i) => ({ ...e, sequence:i+1, id:large.gameId + ":" + (i+1) }));
const start = performance.now();
const source = posterSource(large, "vi", false)!;
assert.ok(source.project("legend", "story", 0, false));
assert.equal(source.project("cast", "feed", 0, false)?.pages, 5);
console.log("PASS: Poster model, 11 fixtures, allowlist, pages, coverage, 10k events in", Math.round(performance.now()-start), "ms");
