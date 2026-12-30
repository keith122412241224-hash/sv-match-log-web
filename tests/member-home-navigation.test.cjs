/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { renderToReadableStream } = require("react-dom/server");
const Home = require("../src/app/page").default;
const Analysis = require("../src/app/analysis/page").default;
const data = require("../src/lib/data");
const actions = require("../src/components/matches/MatchActions");
const { summarizeMatches } = require("../src/lib/analytics");
const { emptyAnalysisAggregates } = require("../src/lib/analysis-aggregates");

const selected = "00000000-0000-4000-8000-000000000001";
const own = { id: "00000000-0000-4000-8000-000000000002", name: "検証エルフ", class_name: "エルフ" };
const opponent = { id: "00000000-0000-4000-8000-000000000003", name: "検証ロイヤル", class_name: "ロイヤル" };

// Render the real page and its async sections inside the authenticated shell.
async function render(Page, params) {
  const page = await Page({ searchParams: Promise.resolve(params) });
  const stream = await renderToReadableStream(page.props.children);
  await stream.allReady;
  return (await new Response(stream).text()).replaceAll("<!-- -->", "");
}

function setup(t) {
  const user = { id: "owner", is_anonymous: false };
  const recent = [{ id: "latest", played_at: "2026-12-30T05:00:00Z", turn_order: "first",
    my_deck: { ...own, id: "legacy-id" }, opponent_deck: opponent, result: "win" }];
  t.mock.method(data, "getCurrentUser", async () => user);
  t.mock.method(data, "getEnvironments", async () => [
    { id: "current", name: "現環境", allow_match_input: true, created_at: "2026-12-31" },
    { id: selected, name: "前環境", allow_match_input: false, created_at: "2026-12-01" }
  ]);
  t.mock.method(data, "getDecks", async () => []);
  const catalog = t.mock.method(data, "getActiveArchetypes", async () => [own, opponent]);
  const history = t.mock.method(data, "getAnalysisArchetypes", async () => [own, opponent]);
  const admin = t.mock.method(data, "getIsAdmin", async () => false);
  const home = t.mock.method(data, "getHomeDashboard", async () => ({ recent, summary: summarizeMatches(recent) }));
  t.mock.method(require("../src/lib/public-reports"), "listReports", async () => []);
  t.mock.method(require("../src/lib/analysis-builds"), "getMyBuildStats", async () => []);
  const stats = t.mock.method(require("../src/lib/analysis-data"), "getAnalysisAggregates", async () => emptyAnalysisAggregates());
  const review = t.mock.method(require("../src/lib/personal-review-server"), "getPersonalReview", async () => ({
    periodStart: "2026-12-24T08:00:00.000Z", asOf: "2026-12-30T00:49:41.803Z", personalAsOf: "2026-12-30T10:26:00.000Z",
    status: "ready", rows: [{ opponentDeckId: opponent.id, highlight: true, rating: 2, wins: 4, total: 10 }]
  }));
  const filters = {};
  const query = {
    select() { return this; },
    eq(key, value) { filters[key] = value; return this; },
    abortSignal() { return this; },
    async maybeSingle() {
      return { data: { my_archetype_id: own.id, match_builds: [{ deck_builds: { name: "対戦時の構築" } }] } };
    }
  };
  t.mock.method(require("../src/lib/supabase/server"), "createSupabaseServerClient", async () => ({ from: () => query }));
  // Match editing requires a mounted Next router.
  t.mock.method(actions, "MatchActionsProvider", ({ children }) => children);
  t.mock.method(actions, "MatchActions", () => null);
  return { user, home, filters, catalog, history, review, admin, stats };
}

test("the last match opens the same environment and active deck under personal direct analysis", async t => {
  const { home, filters, review, stats } = setup(t);
  const html = await render(Home, { environment: selected });
  assert.deepEqual(home.mock.calls[0].arguments, [selected, 20]);
  assert.deepEqual(filters, { user_id: "owner", environment_id: selected, id: "latest" });
  assert.deepEqual(review.mock.calls[0].arguments, [selected, own.id]);
  assert.match(html, /aria-label="戦績の期間"/);
  assert.match(html, /対戦時の構築/);
  assert.match(html.replace(/<[^>]*>/g, ""), /振り返り候補.*検証ロイヤル.*4勝6敗.*◎ 有利.*40%/s);
  const times = html.replace(/<[^>]*>/g, "");
  assert.ok(times.includes("環境開始2026/12/24 17:00（日本時間）"));
  assert.ok(times.includes("環境評価2026/12/30 09:49時点"));
  assert.ok(times.includes("自分の勝率2026/12/30 19:26まで"));
  const links = [...html.matchAll(/href="(\/analysis\?[^"]*#personal-review)"/g)];
  assert.equal(links.length, 1);
  const url = new URL(links[0][1].replaceAll("&amp;", "&"), "https://example.test");
  const params = Object.fromEntries(url.searchParams);
  assert.deepEqual(params, { environment: selected, scope: "mine", winRateMode: "direct", myDeck: own.id });
  const target = await render(Analysis, params);
  assert.match(target, /href="#personal-review"/);
  assert.match(target, /href="#personal-matrix"/);
  const [environment, mode, conditions] = stats.mock.calls[0].arguments;
  assert.equal(environment, selected);
  assert.equal(mode, "direct");
  assert.deepEqual(conditions.myDeckIds, [own.id]);
  assert.equal(conditions.includeAllUsers, false);
});

test("an inactive last deck keeps the personal analysis link without a broken comparison; guests skip private lookups", async t => {
  const { catalog, home, user, review, filters } = setup(t);
  user.is_anonymous = true;
  const guest = await render(Home, { environment: selected });
  assert.deepEqual(home.mock.calls[0].arguments, [selected, 10]);
  assert.doesNotMatch(guest, /戦績の期間|最後に使ったデッキ|#personal-review|対戦時の構築/);
  assert.deepEqual(filters, {});
  user.is_anonymous = false;
  catalog.mock.mockImplementation(async () => [opponent]);
  const html = await render(Home, { environment: selected });
  assert.match(html, /このデッキの対面比較は利用できません/);
  assert.doesNotMatch(html, /#personal-review|myDeck=/);
  assert.ok(html.includes(`href="/analysis?environment=${selected}&amp;scope=mine&amp;winRateMode=direct"`));
  assert.equal(review.mock.callCount(), 0);
});

test("comparison requires personal direct results and a member, while the matrix stays available for personal results", async t => {
  const { user, history, admin } = setup(t);
  for (const [anonymous, scope, winRateMode, active, comparison] of [
    [true, "mine", "direct", true, false],
    [false, "mine", "combined", true, false],
    [false, "all", "direct", true, false],
    [false, "mine", "direct", false, false],
    [false, "mine", "direct", true, true]
  ]) {
    user.is_anonymous = anonymous;
    admin.mock.mockImplementation(async () => !anonymous);
    history.mock.mockImplementation(async () => active ? [own] : []);
    const html = await render(Analysis, { scope, winRateMode, environment: selected });
    assert.equal(html.includes('href="#personal-review"'), comparison);
    assert.equal(html.includes(">環境と比較</button>"), comparison);
    assert.equal(html.includes('href="#personal-matrix"'), scope === "mine");
    assert.equal(html.includes(">対面勝率表</button>"), scope === "mine");
  }
});
