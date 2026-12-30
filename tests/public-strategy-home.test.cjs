/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createElement } = require("react");
const { renderToReadableStream } = require("react-dom/server");
const Home = require("../src/app/page").default;
const Guest = require("../src/app/guest/page").default;
const data = require("../src/lib/data");
const server = require("../src/lib/supabase/server");
const archive = require("../src/lib/public-reports");
const { counterpicks, matchingMatrix, relatedReport } = require("../src/lib/public-counterpicks");
const { PublicEncounterCard } = require("../src/components/environment/PublicEncounterCard");
const actions = require("../src/components/matches/MatchActions");

const environment = { id: "current", name: "調整後", created_at: "2026-11-26T00:00:00Z" };
const edition = {
  environmentName: environment.name, publishedAt: "2026-12-01T05:35:00Z",
  periodStart: "2026-11-26T08:00:00Z", periodEnd: "2026-12-01T05:30:00Z"
};
const decks = ["相手", "候補A", "候補B", "五分", "判定なし", "不利"].map((name, deckId) => ({
  deckId, name, className: "エルフ", tier: deckId === 2 ? 1 : 2
}));
const report = { slug: "pair", title: "相手に対する考え方", summary: "候補Bの使い方",
  environment: environment.name, publishedAt: edition.publishedAt };

async function render(node) {
  const stream = await renderToReadableStream(await node);
  await stream.allReady;
  return new Response(stream).text();
}
const home = (params = {}) => Home({ searchParams: Promise.resolve(params) });

function mockPublic(t, user = null) {
  const fixtures = {
    get_current_public_encounters: { ...edition, updatedAt: edition.publishedAt, totalMatches: 10,
      decks: [{ name: "相手", encounterRate: 40 }] },
    get_current_public_environment_tiers: { ...edition, decks },
    get_current_public_environment_matchups: { ...edition, decks,
      pairs: [{ a: 0, b: 1, rating: -1 }, { a: 0, b: 2, rating: -2 }, { a: 0, b: 3, rating: 0 }, { a: 5, b: 0, rating: -2 }] }
  };
  t.mock.method(data, "getCurrentUser", async () => user);
  const environments = t.mock.method(data, "getInputEnabledEnvironments", async () => [
    environment, { ...environment, id: "old", created_at: "2026-10-10T00:00:00Z" }
  ]);
  const list = t.mock.method(archive, "listReports", async () => [
    report, { ...report, slug: "second" }, { ...report, slug: "third" }
  ]);
  const rpc = t.mock.fn((key) => {
    const response = { data: fixtures[key], error: null };
    return { ...response, abortSignal: async () => response };
  });
  t.mock.method(server, "createSupabaseServerClient", async () => ({ rpc }));
  return { fixtures, list, rpc, environments };
}

test("logged-out home uses only public releases, Tier 1, TOP3 and two recent reports", async t => {
  const { rpc, list } = mockPublic(t);
  const html = await render(home());
  assert.match(html, /シャドバWB 環境攻略/);
  assert.ok(html.indexOf("Tier 1") < html.indexOf("よく当たる相手と対策"));
  const tier = html.split('aria-labelledby="public-tier-heading"')[1].split("</section>")[0];
  assert.match(tier, /候補B/);
  assert.doesNotMatch(tier, /候補A/);
  for (const path of ["/?view=tier#public-tier-heading", "/meta", "/matchups", "/reports", "/cards", "/guest?tab=input",
    "/guest", "/login", "/login?mode=signup", "/guide", "/reports/second"]) assert.ok(html.includes('href="' + path + '"'), path);
  assert.doesNotMatch(html, /\/reports\/third|更新遅延/);
  assert.equal(list.mock.callCount(), 1);
  assert.equal(rpc.mock.callCount(), 3);
  assert.deepEqual(rpc.mock.calls.find(c => c.arguments[0] === "get_current_public_encounters").arguments[1],
    { p_expected_environment_id: "current" });
  const counters = html.split('name="encounter-counter"')[1].split("</details>")[0].split("</summary>")[1];
  assert.match(counters, /候補B.*◎.*有利.*候補A.*○.*微有利.*reports\/pair/);
  assert.doesNotMatch(counters, /五分|判定なし|不利/);
});

test("the old guide index redirects directly to the full Tier table; both public views keep the guide links", async t => {
  const index = require("../src/app/deck-guides/page").default;
  assert.throws(() => index(), error =>
    error.digest === "NEXT_REDIRECT;replace;/?view=tier#public-tier-heading;308;");
  const { fixtures } = mockPublic(t);
  fixtures.get_current_public_environment_tiers.decks = [
    { name: "テンポエルフ", tier: 1, className: "エルフ" },
    { name: "コンボエルフ", tier: 3, className: "エルフ" }
  ];
  const landing = await render(home());
  const tier = await render(home({view: "tier"}));
  for (const html of [landing,tier]) {
    assert.doesNotMatch(html, /href="\/deck-guides"|デッキ攻略一覧|デッキ別攻略・レシピ一覧/);
    assert.ok(html.includes('href="/deck-guides/tempo-elf"'));
  }
  assert.ok(!landing.includes('href="/deck-guides/combo-elf"'));
  assert.ok(tier.includes('href="/deck-guides/combo-elf"'));
});

test("standalone encounter card preserves the full JST interval and omits times without a snapshot", async t => {
  const { fixtures } = mockPublic(t);
  const html = await render(createElement(PublicEncounterCard));
  assert.deepEqual([...html.matchAll(/<time [^>]*>([^<]+)<\/time>/g)].map(m => m[1]),
    ["2026/11/26 17:00", "2026/12/01 14:30", "2026/12/01 14:35"]);
  fixtures.get_current_public_encounters.totalMatches = 0;
  const empty = await render(createElement(PublicEncounterCard));
  assert.match(empty, /現在表示できる集計データはありません。/);
  assert.doesNotMatch(empty, /<time |name="encounter-counter"/);
});

test("after rollover old Tier and matchup releases cannot supply new counterpicks", async t => {
  const { fixtures, environments } = mockPublic(t);
  fixtures.get_current_public_environment_tiers.environmentName = "調整前";
  fixtures.get_current_public_environment_matchups.environmentName = "調整前";
  const html = await render(home());
  assert.match(html, /40\.0%/);
  assert.match(html, /Tier表を準備中/);
  assert.doesNotMatch(html, /候補B|対策候補/);
  environments.mock.mockImplementation(async () => []);
  const pending = await render(home());
  assert.match(pending, /新環境のデータを集計中/);
  assert.match(pending, /id="public-tier-heading"/);
  assert.doesNotMatch(pending, /40\.0%/);
});

test("missing or replaced publications and empty matrices are ignored", () => {
  const matrix = { ...edition, decks };
  assert.equal(matchingMatrix(edition, matrix), matrix);
  assert.equal(matchingMatrix(null, matrix), null);
  assert.equal(matchingMatrix(edition, null), null);
  assert.equal(matchingMatrix(edition, { ...matrix, decks: [] }), null);
  for (const key of Object.keys(edition)) assert.equal(matchingMatrix({ ...edition, [key]: "changed" }, matrix), null);
});

test("no speculative counters for unknown, duplicate, mirror-only or non-positive rows", () => {
  const matrix = { decks: decks.slice(0, 2), ratings: [[2, 2], [null, null]] };
  assert.match(counterpicks(null, "相手").message, /準備中/);
  assert.match(counterpicks(matrix, "未知").message, /照合できません/);
  assert.match(counterpicks(matrix, "相手").message, /判定はありません/);
  assert.match(counterpicks({ ...matrix, decks: [decks[0], decks[0]] }, "相手").message, /照合できません/);
  for (const rating of [-2, -1, 0]) {
    matrix.ratings[1][0] = rating;
    assert.match(counterpicks(matrix, "相手").message, /有利・微有利の判定はありません/);
  }
});

test("related articles require both names in the same environment", () => {
  const unrelated = [{ ...report, environment: "自由記事" }, { ...report, title: "解説" }, { ...report, summary: "" }];
  assert.equal(relatedReport(unrelated, environment.name, "相手", ["候補B"]), undefined);
  assert.equal(relatedReport([...unrelated, report], environment.name, "相手", ["候補B"]), report);
});

test("failure to fetch reports leaves matchups available", async t => {
  const { list } = mockPublic(t);
  list.mock.mockImplementation(async () => { throw new Error("offline"); });
  const html = await render(home());
  assert.match(html, /環境レポートを取得できませんでした/);
  assert.match(html, /候補B.*◎/);
});

test("members keep their personal dashboard and the complete Tier shortcut", async t => {
  const { rpc } = mockPublic(t, { is_anonymous: false });
  t.mock.method(data, "getEnvironments", async () => [environment]);
  const dashboard = t.mock.method(data, "getHomeDashboard", async () => ({ summary: { total: 0 }, recent: [] }));
  const node = await home();
  assert.equal(node.props.activeHref, "/");
  assert.equal(dashboard.mock.callCount(), 1);
  assert.equal(rpc.mock.callCount(), 0);
  const html = await render(home({ view: "tier" }));
  assert.match(html, /最新Tier表（一般公開）/);
  assert.match(html, /会員ホームに戻る/);
  assert.doesNotMatch(html, /よく当たる相手と対策|無料登録|ゲストで試す/);
});

test("card search stays available from member and guest homes", async t => {
  // Match editing needs a mounted Next router. Render only its children in this link test.
  t.mock.method(actions, "MatchActionsProvider", ({ children }) => children);
  const user = { is_anonymous: false };
  mockPublic(t, user);
  t.mock.method(data, "getEnvironments", async () => [environment]);
  t.mock.method(data, "getHomeDashboard", async () => ({ summary: { total: 0 }, recent: [] }));
  t.mock.method(data, "getActiveArchetypes", async () => []);
  for (const anonymous of [false, true]) {
    user.is_anonymous = anonymous;
    const html = await render((await home()).props.children);
    assert.match(html, /href="\/cards"/);
    assert.equal(html.includes('href="/environment?tab=review"'), !anonymous);
  }
  const guest = await render(Guest({ searchParams: Promise.resolve({}) }));
  assert.equal((guest.match(/href="\/cards"/g) || []).length, 1);
});

test("guest links only accept one known tab and show the shared rights notice", async t => {
  t.mock.method(data, "getActiveArchetypes", async () => []);
  t.mock.method(data, "getEnvironments", async () => [environment]);
  t.mock.method(actions, "MatchActionsProvider", ({ children }) => children);
  for (const tab of [undefined, "home", "unknown", ["input", "home"], ["matrix", "matrix"]]) {
    const page = await Guest({ searchParams: Promise.resolve({ tab }) });
    assert.equal(page.props.initialTab, "home");
  }
  for (const [tab, label] of Object.entries({ home: "ホーム", input: "戦績入力", analysis: "戦績分析", matrix: "対面勝率表" })) {
    const html = await render(Guest({ searchParams: Promise.resolve({ tab }) }));
    assert.deepEqual([...html.matchAll(/<button [^>]*aria-current="page"[^>]*>([^<]+)<\/button>/g)].map(m => m[1]), [label]);
    const footer = html.match(/<footer[^>]*>(.*?)<\/footer>/s)?.[1] ?? "";
    assert.match(footer, /利用規約/);
    assert.match(footer, /プライバシーポリシー/);
    assert.match(footer, /ゲーム・大会画像 © Cygames, Inc\./);
    assert.match(footer, /著作権・免責事項について/);
  }
});
