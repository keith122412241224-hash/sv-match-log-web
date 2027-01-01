/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { currentDeckName, withCurrentDeckName } = require("../src/lib/deck-names");
const { deckPortrait, representativeDeck } = require("../src/lib/deck-portraits");
const { guideHref, guideNames } = require("../src/lib/deck-guide-paths");
const { guideStats, guideReports } = require("../src/lib/deck-guide-data");
const { counterpicks, relatedReport } = require("../src/lib/public-counterpicks");
const { encounterShortcuts } = require("../src/components/DeckSelectDialog");
const { buildHomePeriods } = require("../src/lib/home-periods");

const renames = [
  ["人形ネメシス", "N人形ネメシス", 11174110, "puppet-nemesis"],
  ["アーティファクトネメシス", "人形AFネメシス", 10774120, "artifact-nemesis"],
];
const leader = "ネメシス";

for (const [old, current, card, slug] of renames) {
  test(current + " retains the same artwork and guide without duplicate routes", () => {
    for (const name of [old, current]) {
      assert.equal(currentDeckName(name), current);
      assert.deepEqual(deckPortrait(name, leader), { leader, card });
      assert.equal(guideHref({ name, className: leader }), "/deck-guides/" + slug);
      assert.equal(guideHref({ name, className: "エルフ" }), null);
      assert.equal(guideHref({ name: name + " " }), null);
      assert.equal(deckPortrait(name + "改"), null);
    }
    assert.equal(representativeDeck(card), current);
    assert.equal(guideNames.includes(old), false);
    assert.equal(guideNames.filter(n => n === current).length, 1);
    assert.equal(currentDeckName(old, "エルフ"), old);
    assert.equal(currentDeckName(old + "改"), old + "改");
    assert.equal(currentDeckName("融合AFネメシス"), "融合AFネメシス");
  });

  test(current + " is matched in mixed-version snapshots without guessing ambiguous rows", () => {
    const deck = { id: "one", name: current, class_name: leader };
    const oldDeck = Object.freeze({ id: "old", name: old, class_name: leader });
    assert.equal(withCurrentDeckName(oldDeck).id, "old");
    const ranks = [{ name: old, rate: 20 }];
    assert.deepEqual(encounterShortcuts([deck], ranks), [{ deck, rank: 1, rate: 20 }]);
    assert.deepEqual(encounterShortcuts([deck, oldDeck], ranks), []);
    assert.deepEqual(encounterShortcuts([deck], [...ranks, { name: current, rate: 8 }]), []);
    const decks = [{ name: old, className: leader, deckId: 0, tier: 2 },
      { name: "スペルウィッチ", className: "ウィッチ", deckId: 1, tier: 1 }];
    const release = { decks, environmentName: "E", publishedAt: "p", periodStart: "s", periodEnd: "e" };
    const matrix = { ...release, ratings: [[null, -1], [1, null]] };
    const meta = { environmentName: "E", snapshot: { encounters: ranks, wins: [], totalMatches: 100 } };
    const stats = guideStats(current, release, meta, matrix);
    assert.equal(stats.tier, 2);
    assert.deepEqual(stats.ranking.encounter, { rank: 1, rate: 20 });
    assert.equal(stats.rows[0].rating, -1);
    assert.equal(counterpicks(matrix, current).picks[0].rating, 1);
    const duplicate = [...decks, { ...decks[0], name: current, deckId: 2 }];
    assert.equal(guideStats(current, { ...release, decks: duplicate }, meta, matrix).tier, null);
    assert.deepEqual(guideStats(current, release, meta, { ...matrix, decks: duplicate }).rows, []);
    const report = Object.freeze({ title: old, summary: decks[1].name, environment: "E" });
    assert.deepEqual(guideReports(current, [report], "E"), [report]);
    assert.equal(relatedReport([report], "E", decks[1].name, [current]), report);
    assert.equal(relatedReport([report], "E", current, [decks[1].name]), report);
    assert.equal(report.title, old);
    assert.equal(decks[0].name, old);
  });
}

test("home groups the two generations of each label once without mixing the two decks", () => {
  const dayStart = "2026-12-31T15:00:00.000Z";
  const recent = renames.flatMap(pair => pair.slice(0, 2)).map((name,i) => ({
    id: "test-" + i, played_at: dayStart, turn_order: "first", result: i % 2 ? "win" : "lose",
    opponent_deck: Object.freeze({ name, class_name: leader })
  }));
  const data = buildHomePeriods({ dashboard: { recent, summary: { total: 4, wins: 2 } }, dayStart });
  for (const period of [data.today, data.recent, data.environment]) {
    assert.deepEqual(period.opponents.map(o => [o.name, o.count]), renames.map(r => [r[1], 2]));
    assert.equal(period.total, 4);
    assert.equal(period.wins, 2);
  }
});
