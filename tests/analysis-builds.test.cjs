/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const data = require("../src/lib/data");
const server = require("../src/lib/supabase/server");
const analysis = require("../src/lib/analysis-data");
const { getAnalysisPageData } = require("../src/lib/analysis-page-data");
const { checkedBuildStats } = require("../src/lib/analysis-builds");
const { BuildComparison } = require("../src/components/analysis/BuildComparison");
const { AnalysisSummaryList } = require("../src/components/analysis/AnalysisSummaryList");

const id = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const a = id(1), b = id(2), env = id(3);
const deck = { id: a, name: "人形ネメシス", class_name: "ネメシス" };
const aggregates = { groups: [{ cardMyDeckId: a, wins: 30, total: 50 }, { cardMyDeckId: a, wins: 25, total: 50 }] };
const rows = [
  { deckId: a, buildId: id(10), name: "アリス採用型", archived: false, total: 50, wins: 30 },
  { deckId: a, buildId: id(11), name: "標準構築", archived: true, total: 40, wins: 20 },
  { deckId: a, buildId: null, name: null, archived: false, total: 10, wins: 5 }
];

test("member-only analysis uses identical filters, including the JST end minute, without changing the main query", async t => {
  let user = { id: id(30), is_anonymous: false };
  t.mock.method(data, "getCurrentUser", async () => user);
  t.mock.method(data, "getIsAdmin", async () => true);
  t.mock.method(data, "getEnvironments", async () => [{ id: env, name: "以前の環境", allow_match_input: false }]);
  t.mock.method(data, "getDecks", async () => []);
  t.mock.method(data, "getAnalysisArchetypes", async () => [deck, { id: b, name: "テンポエルフ", class_name: "エルフ" }]);
  const aggregate = t.mock.method(analysis, "getAnalysisAggregates", async () => aggregates);
  const rpc = t.mock.fn(() => ({ abortSignal: async () => ({ data: rows, error: null }) }));
  t.mock.method(server, "createSupabaseServerClient", async () => ({ rpc }));
  const params = { environment: env, myDeck: a, opponentDeckIds: [a,b].join(","), turnOrder: "second",
    playedFrom: "2026-12-25T09:30", playedTo: "2026-12-25T09:30", ranks: "master:ruby,unranked" };
  const page = await getAnalysisPageData(params);
  assert.equal(page.buildStats[a].length, 3);
  assert.equal(page.aggregates, aggregates);
  const [environment, mode, filters, , ranks] = aggregate.mock.calls[0].arguments;
  assert.equal(mode, "direct");
  assert.equal(environment, env);
  assert.equal(filters.playedAtFrom, "2026-12-25T00:30:00.000Z");
  assert.equal(filters.playedAtTo, "2026-12-25T00:30:59.999Z");
  assert.deepEqual(rpc.mock.calls[0].arguments, ["get_my_build_stats", {
    p_environment_id: env, p_my_deck_ids: filters.myDeckIds, p_opponent_deck_ids: filters.opponentDeckIds,
    p_turn_order: "second", p_result: null, p_played_from: filters.playedAtFrom, p_played_to: filters.playedAtTo, p_rank_filters: ranks
  }]);
  for (const extra of [{ scope: "all", winRateMode: "direct" }, { winRateMode: "combined" }]) {
    assert.equal((await getAnalysisPageData({ ...params, ...extra })).buildStats, undefined);
  }
  user = { is_anonymous: true };
  assert.equal((await getAnalysisPageData(params)).buildStats, undefined);
  assert.equal(rpc.mock.callCount(), 1);
  user = { is_anonymous: false };
  rpc.mock.mockImplementation(() => { throw Error("RPC unavailable"); });
  const offline = await getAnalysisPageData(params);
  assert.equal(offline.buildStats, null);
  assert.equal(offline.aggregates, aggregates);
});

test("truncated, duplicated, stale or inconsistent build responses cannot change displayed totals", () => {
  assert.deepEqual(checkedBuildStats([], aggregates), {});
  for (const bad of [null, {}, rows.slice(1), [...rows, rows[2]], ...[
    { wins: 31 }, { wins: -1 }, { total: 2.5 }, { name: "" }, { archived: 1 }, { deckId: b }, { buildId: null },
  ].map(change => [{ ...rows[0], ...change }, ...rows.slice(1)])]) {
    assert.equal(checkedBuildStats(bad, aggregates), null);
  }
  assert.deepEqual(checkedBuildStats([{ ...rows[2], total: 100, wins: 55 }], aggregates), {});
});

test("summary highlights only decks with builds; comparison preserves named, hidden, unspecified and aggregate counts", () => {
  const buildStats = checkedBuildStats(rows, aggregates);
  const content = renderToStaticMarkup(React.createElement(BuildComparison, { deck: deck.name, rows: buildStats[a] }));
  assert.match(content, /アリス採用型.*>50<.*>30<.*>60%<.*標準構築.*非表示.*構築指定なし.*合計.*>100<.*>55<.*>55%</);
  const props = { summaries: [{ deck, total: 100, winRate: 55 }], combined: false, showStreak: true, selectedDeck: deck };
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(AnalysisSummaryList, props)), /構築別/);
  assert.match(renderToStaticMarkup(React.createElement(AnalysisSummaryList, { ...props, buildStats })), /id="my-builds".*構築別 2件/);
  const unused = checkedBuildStats([{ ...rows[0], total: 0, wins: 0 }], { groups: [] });
  const empty = renderToStaticMarkup(React.createElement(AnalysisSummaryList, { ...props, summaries: [], buildStats: unused }));
  assert.match(empty, /id="my-builds".*この条件に合う戦績はありません。.*アリス採用型.*>0<.*>0<.*>-</);
});
