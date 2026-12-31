/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildWeeklyPeriod, buildWeeklyReport, buildWeeklyReportFromAggregates } = require("../src/lib/weekly-report");
const { periodCounts } = require("./period-report-fixture.cjs");

const decks = [
  { id: "a", name: "コンボエルフ", class_name: "エルフ", is_other: false },
  { id: "b", name: "スペルウィッチ", class_name: "ウィッチ", is_other: false },
  { id: "x", name: "その他エルフ", class_name: "エルフ", is_other: true },
  { id: "y", name: "その他ウィッチ", class_name: "ウィッチ", is_other: true }
];
const period = buildWeeklyPeriod("2026-12-01");
const games = (my, opp, result, n) => Array.from({ length: n }, (_, i) => ({
  id: my + opp + i, my_deck_id: "private1", opponent_deck_id: "private2",
  my_archetype_id: my, opponent_archetype_id: opp, result, played_at: period.startIso
}));

function compare(current, previous = []) {
  const report = buildWeeklyReportFromAggregates({
    version: 1, current: periodCounts(current), previous: periodCounts(previous)
  }, decks, period);
  assert.deepEqual(report, buildWeeklyReport(current, previous, decks, period));
  assert.doesNotMatch(JSON.stringify(report), /その他エルフ|その他ウィッチ|private[12]/);
  return report;
}

test("period reports keep ordinary-side wins and full shares, ranking only standard decks in both periods", () => {
  const report = compare([
    ...games("a","b","win",10), ...games("a","x","lose",40), ...games("x","a","lose",10),
    ...games("y","x","win",20), ...games("y","b","lose",20)
  ], [
    ...games("a","b","lose",20), ...games("x","a","lose",30), ...games("a","y","win",50)
  ]);
  assert.equal(report.totalMatches, 100);
  assert.equal(report.previousTotalMatches, 100);
  assert.deepEqual(report.opponentDeckRanking.map(r => [r.deckId,r.rank,r.share,r.previousRank,r.previousShare]),
    [["b",1,30,2,20],["a",2,10,1,30]]);
  const a = report.myDeckWinRates.find(r => r.deckId === "a");
  assert.deepEqual([a.matches,a.wins,a.previousMatches,a.previousWinRate], [60,20,100,80]);
  assert.deepEqual(report.unifiedMatchups.map(r => [r.deckAId,r.deckBId,r.totalMatches,r.previousTotalMatches]), [["a","b",10,20]]);
  const tier = report.tierCandidates.find(r => r.deckId === "a");
  assert.deepEqual([tier.matches,tier.winRate,tier.previousWinRate], [10,100,0]);
  assert.equal(report.tierCandidates.length, 2);
  assert.ok(report.aiJson.notes.some(n => n.includes("標準デッキ側")));
});

test("opponents in other classes alone cannot create a matchup, correlation or Tier candidate", () => {
  const report = compare([...games("x","b","win",40), ...games("x","y","lose",60)]);
  assert.equal(report.aiJson.summary.totalMatches, 100);
  assert.equal(report.myDeckWinRates[0].losses, 40);
  assert.equal(report.opponentDeckRanking[0].share, 40);
  assert.deepEqual(report.unifiedMatchups, []);
  assert.deepEqual(report.tierCandidates, []);
  assert.deepEqual(report.correlation, []);
});
