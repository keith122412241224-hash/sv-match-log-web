/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const server = require("../src/lib/supabase/server");
const { currentTiers } = require("../src/components/environment/PublicTierCard");
const { getPublicMatchups } = require("../src/lib/public-matchups");
const { matchingMatrix, counterpicks, uniqueOpponent } = require("../src/lib/public-counterpicks");
const { getPublicMeta } = require("../src/lib/public-meta");
const { getPublicEncounterSnapshot } = require("../src/lib/public-encounter-snapshot");
const { ReviewReport } = require("../src/components/environment-review/ReviewReport");
const { RANK_ATOMS } = require("../src/lib/rank-selection");
const { reviewSource } = require("../src/lib/creator/review-source");
const { buildDisplay, settingsFor } = require("../src/lib/creator/live-output");

const edition = {
  environmentName: "合成環境", periodStart: "2026-12-26T15:00:00Z",
  periodEnd: "2027-01-02T15:00:00Z", publishedAt: "2027-01-02T15:05:00Z"
};
const old = ["人形ネメシス", "アーティファクトネメシス"];
const current = ["N人形ネメシス", "人形AFネメシス"];
const names = decks => decks.map(d => d.name);
const rows = old.map((name, i) => ({ name, className: "ネメシス", tier: i + 1 }));

function mock(t, fixtures) {
  t.mock.method(server, "createSupabaseServerClient", async () => ({
    rpc(key) {
      const response = { data: fixtures[key], error: null };
      return { ...response, abortSignal: async () => response };
    }
  }));
}

test("released Tier and matchup labels follow the catalog without moving or merging matrix slots", async t => {
  const matrix = { ...edition, decks: rows, pairs: [{ a: 0, b: 1, rating: -2 }] };
  mock(t, { get_current_public_environment_tiers: { ...edition, decks: rows },
    get_current_public_environment_matchups: matrix });
  const tier = await currentTiers();
  const matchups = matchingMatrix(tier, await getPublicMatchups());
  assert.deepEqual(names(tier.decks), current);
  assert.deepEqual(tier.decks.map(d => d.tier), [1, 2]);
  assert.deepEqual(names(matchups.decks), current);
  assert.deepEqual(matchups.ratings, [[null, -2], [2, null]]);
  assert.equal(counterpicks(matchups, current[0]).picks[0].deck.name, current[1]);
  assert.deepEqual(names(rows), old);
  matrix.decks = [...rows, { ...rows[0], name: current[0] }];
  const ambiguous = await getPublicMatchups();
  assert.equal(ambiguous.decks.length, 3);
  assert.equal(uniqueOpponent(ambiguous, current[0]), null);
});

test("cached encounters, win rates and weekly movements keep their rates and order across renames", async t => {
  const base = { ...edition, updatedAt: edition.publishedAt, totalMatches: 100 };
  const history = [[10, 11, null, 15, 18, 19, 20], [19, 18, 17, 16, 15, 14, 13]];
  const comparison = { previousStart: "2026-12-19T15:00:00Z",
    increases: [{ name: old[0], previousRate: 10, currentRate: 20 }],
    decreases: [{ name: old[1], previousRate: 19, currentRate: 13 }] };
  const encounters = old.map((name, i) => ({ name, rate: i ? 13 : 20 }));
  const meta = { ...base, encounters, wins: [{ name: old[1], rate: 55 }], trends: { history, comparison } };
  mock(t, { get_current_public_meta: meta, get_current_public_encounters: { ...base,
    decks: encounters.map(({ name, rate }) => ({ name, encounterRate: rate })) } });
  const before = structuredClone(meta);
  const top = await getPublicEncounterSnapshot({ id: "test", name: edition.environmentName });
  assert.deepEqual(names(top.decks), current);
  const { snapshot } = await getPublicMeta();
  assert.deepEqual(snapshot.encounters, [{ name: current[0], rate: 20 }, { name: current[1], rate: 13 }]);
  assert.deepEqual(snapshot.wins, [{ name: current[1], rate: 55 }]);
  assert.deepEqual(snapshot.trends.history, history);
  assert.deepEqual(snapshot.trends.comparison.increases, [{ name: current[0], previousRate: 10, currentRate: 20 }]);
  assert.deepEqual(snapshot.trends.comparison.decreases, [{ name: current[1], previousRate: 19, currentRate: 13 }]);
  assert.deepEqual(meta, before);
});

test("member and live artwork relabel only the displayed decks, preserving preview, prose, IDs and measurements", () => {
  const [a, b] = ["00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"];
  const decks = rows.map(({ name, className }, i) => ({ deckId: i ? b : a, name, className, encounterRate: 10, winRate: 50 }));
  const publication = { run_id: "test", as_of: edition.periodEnd, published_at: edition.publishedAt, payload: {
    snapshot: { ...edition, asOf: edition.periodEnd, ranks: RANK_ATOMS, matchCount: 100, shortMatchCount: 40,
      decks, pairs: [{ a, b, count: 20, winRate: 60 }] },
    evaluation: { overview: { facts: "人形ネメシスの記録。" }, comparison: "available",
      decks: decks.map(({ deckId }, i) => ({ deckId, tier: i + 1, reason: "保存済み" })),
      pairs: [{ a, b, rating: 2, reason: "保存済み" }] },
    previousTiers: {}
  } };
  const before = structuredClone(publication);
  const render = preview => renderToStaticMarkup(createElement(ReviewReport, { publication, preview }));
  const member = render(false);
  for (const name of current) assert.ok(member.includes('aria-label="' + name + '"'));
  assert.match(member, /人形ネメシスの記録。/);
  assert.doesNotMatch(member, /N人形ネメシスの記録。/);
  const preview = render(true);
  for (const name of old) assert.ok(preview.includes('aria-label="' + name + '"'));
  const source = reviewSource(publication);
  assert.deepEqual(source.decks.map(d => d.deckId), [a, b]);
  assert.deepEqual(source.decks.map(d => d.card), [11174110, 10774120]);
  assert.deepEqual(source.pairs, [{ a, b, rating: 2, count: 20, winRate: 60 }]);
  for (const kind of ["tier", "correlation"]) {
    const { output } = buildDisplay({ source }, kind, settingsFor(kind));
    assert.deepEqual(names(output.images), current);
  }
  assert.deepEqual(publication, before);
});
