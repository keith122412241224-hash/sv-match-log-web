/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { setup, matrixRedirect } = require('./server-page-fixture.cjs');
const { state, pages } = setup();
const Matches = require('../src/app/matches/page').default;
const { GET } = require('../src/app/api/analysis/route');
const server = require('../src/lib/supabase/server');
const params = { environment: 'old', ranks: 'a,aa', result: 'win', turnOrder: 'first' };
const api = () => GET(new Request('https://local.test/api/analysis?' + new URLSearchParams(params)));

function mockEnvironments(t) {
  const client = server.createSupabaseServerClient();
  let response;
  t.mock.method(server, 'createSupabaseServerClient', async () => {
    const db = await client;
    return { ...db, from(table) {
      if (table !== 'environments') return db.from(table);
      return { select() { return this; }, order() { return this; }, then(resolve, reject) {
        return Promise.resolve().then(() => response()).then(resolve, reject);
      } };
    } };
  });
  t.mock.method(require('../src/lib/member-decks-server'), 'getMemberDeckState', async () => ({ favorites: [], builds: [], active: {} }));
  return set => { response = set; };
}

test('failed and empty environment lists never widen home, analysis, input or matrix to all environments', async t => {
  const set = mockEnvironments(t);
  for (const [empty, load] of [
    [false, () => ({ data: state.environments, error: { message: 'PRIVATE' } })],
    [false, () => { throw new Error('PRIVATE'); }],
    [false, () => ({ data: null, error: null })],
    [false, () => ({ data: [{ id: '' }], error: null })],
    [true, () => ({ data: [], error: null })]
  ]) {
    set(load);
    for (const page of [...Object.values(pages), Matches]) {
      const tree = await page({ searchParams: Promise.resolve(params) });
      assert.deepEqual(state.calls, []);
      const html = renderToStaticMarkup(tree.props.children);
      assert.doesNotMatch(html, /PRIVATE|対象登録戦績|最近10戦|name="environment_id"|総合環境評価と比較/);
      if (empty) {
        assert.match(html, /環境がまだありません/);
        assert.doesNotMatch(html, /取得できません/);
      } else {
        assert.match(html, /role="alert"/);
        assert.match(html, /環境一覧を取得できませんでした/);
        assert.match(html, /再読み込み/);
        assert.doesNotMatch(html, /環境がまだありません|環境の指定が不正/);
      }
    }
    const unavailable = await api();
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.headers.get('cache-control'), 'private, no-store');
    assert.doesNotMatch(await unavailable.text(), /PRIVATE|registeredMatches/);
    assert.deepEqual(state.calls, []);
    assert.ok(!state.reads.includes('matches'));
  }

  set(() => ({ data: state.environments, error: null }));
  await pages.home({ searchParams: Promise.resolve(params) });
  assert.equal((await api()).status, 200);
  const target = await matrixRedirect(pages.matrix, { ...params, scope: 'mine' });
  assert.equal(target.searchParams.get('environment'), 'old');
  assert.equal(target.searchParams.get('ranks'), 'a,aa');
  assert.deepEqual(state.calls.map(call => call.name).sort(), ['get_analysis_aggregates_v3', 'get_home_dashboard', 'get_my_build_stats']);
  for (const { name, args } of state.calls) {
    assert.equal(args.p_environment_id, 'old');
    if (name !== 'get_home_dashboard') {
      assert.deepEqual(args.p_rank_filters, ['a', 'aa']);
      assert.equal(args.p_result, 'win');
      assert.equal(args.p_turn_order, 'first');
    }
  }
});
