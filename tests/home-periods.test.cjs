/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { buildHomePeriods, homeDayStart, streakLabel } = require("../src/lib/home-periods");
const { HomePeriods } = require("../src/components/HomePeriods");
const { summarizeMatches } = require("../src/lib/analytics");

const dayStart = "2026-12-29T15:00:00.000Z";
const decks = [
  { id: "one", name: "テンポエルフ", class_name: "エルフ" },
  { id: "two", name: "兎ビショップ", class_name: "ビショップ" },
  { id: "three", name: "海賊ロイヤル", class_name: "ロイヤル" },
  { id: "four", name: "魔手ウィッチ", class_name: "ウィッチ" }
];
const game = (played_at, result = "win", turn_order = "first", opponent_deck = decks[0]) => ({
  played_at, result, turn_order, opponent_deck, id: "private-match"
});
const dashboard = (games, limit = 20) => ({ recent: games.slice(0, limit), summary: summarizeMatches(games) });
const render = periods => renderToStaticMarkup(React.createElement(HomePeriods, { periods }));

test("today is the half-open JST day, not the server or browser local date", () => {
  const before = "2026-12-29T14:59:59.999999Z";
  const end = "2026-12-30T15:00:00Z";
  assert.equal(homeDayStart(new Date(before)), "2026-12-28T15:00:00.000Z");
  assert.equal(homeDayStart(new Date(dayStart)), dayStart);
  const games = [game(end), game("2026-12-30T14:59:59.999999Z", "lose", "second"), game(dayStart), game(before)];
  const periods = buildHomePeriods({ dashboard: dashboard(games), dayStart });
  assert.equal(periods.today.total, 2);
  assert.equal(periods.today.winRate, 50);
  assert.equal(periods.today.firstWinRate, 100);
  assert.equal(periods.today.secondWinRate, 0);
  assert.deepEqual(periods.today.results, ["lose", "win"]);
  assert.equal(periods.recent.total, 4);
  assert.equal(periods.environment.total, 4);
  assert.match(render(periods), /aria-pressed="true"[^>]*>今日</);
  assert.doesNotMatch(JSON.stringify(periods), /private-match|played_at|opponentDeckId|"id"/);
});

test("no match today selects the most recent games, with empty and capped histories labeled honestly", () => {
  const games = Array.from({ length: 25 }, () => game("2026-12-20T02:30:00Z"));
  for (const limit of [10, 20]) {
    const periods = buildHomePeriods({ dashboard: dashboard(games, limit), dayStart });
    assert.equal(periods.today.total, 0);
    assert.equal(periods.recent.total, limit);
    assert.equal(periods.recent.secondWinRate, null);
    assert.match(render(periods), new RegExp('aria-pressed="true"[^>]*>直近' + limit + '戦<'));
    assert.equal((render(periods).match(/>勝<\/li>/g) ?? []).length, limit);
  }
  const empty = buildHomePeriods({ dashboard: dashboard([]), dayStart });
  assert.equal(empty.recent.winRate, null);
  assert.match(render(empty), /この環境の戦績はまだありません/);
});

test("more than twenty in a day uses the complete counts for today and environment, never a rolling estimate", () => {
  const games = [
    ...Array.from({ length: 20 }, () => game(dayStart)),
    game(dayStart, "lose", "second", decks[1]),
    game("2026-12-27T12:00:00Z", "win", "second", decks[0])
  ];
  const todayGroups = [
    { total: 20, wins: 20, turnOrder: "first", cardOpponentDeckId: "one", opponentDeckId: "archetypeA" },
    { total: 1, wins: 0, turnOrder: "second", cardOpponentDeckId: "two", opponentDeckId: "archetypeB" }
  ];
  const environmentGroups = [...todayGroups, { total: 1, wins: 1, turnOrder: "second", cardOpponentDeckId: "one", opponentDeckId: "archetypeA" }];
  const input = { dashboard: dashboard(games), dayStart, decks };
  const { today, recent, environment } = buildHomePeriods({ ...input, todayGroups, environmentGroups });
  assert.equal(recent.total, 20);
  assert.equal(recent.winRate, 100);
  assert.equal(today.total, 21);
  assert.equal(today.wins, 20);
  assert.equal(today.secondWinRate, 0);
  assert.deepEqual(today.opponents.map(o => o.count), [20, 1]);
  assert.equal(environment.total, 22);
  assert.equal(environment.secondWinRate, 50);
  assert.deepEqual(environment.opponents.map(o => o.count), [21, 1]);
  assert.equal(environment.results.length, 20);
  const failed = buildHomePeriods(input);
  assert.equal(failed.today, null);
  assert.equal(failed.environment.winRate, input.dashboard.summary.winRate);
  assert.equal(failed.environment.opponents, null);
  const stale = buildHomePeriods({ ...input, environmentGroups: todayGroups, todayGroups: [] });
  assert.equal(stale.today, null);
  assert.equal(stale.environment.turns, null);
});

test("top three keeps recent ties, ignores unclassified opponents only in the ranking, and does not mutate results", () => {
  const games = [1, 3, 0, 0, 2, 2, null].map(i => game(dayStart, "win", "first", i == null ? null : decks[i]));
  const periods = buildHomePeriods({ dashboard: dashboard(games), dayStart });
  assert.deepEqual(periods.today.opponents.map(o => o.name), [decks[0].name, decks[2].name, decks[1].name]);
  assert.equal(periods.today.total, 7);
  assert.equal(streakLabel(periods.today.results), "直近7戦全勝");
  assert.equal(streakLabel(["lose", "lose", "win"]), "2連敗中");
  assert.equal(streakLabel(["win", "lose"]), "");
  assert.equal(streakLabel([]), "");
});
