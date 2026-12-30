/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { getAdminNavigation } = require('../src/lib/admin-navigation');

function stub(name, exports) {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

const decks = ['AF', 'af', 'ＡＦ', '人形'].map((name, i) => ({
  name, id: String(i + 1), class_name: i === 1 ? 'エルフ' : 'ネメシス', is_active: i !== 0, sort_order: i
}));
let admin = true;
let environments = [];
let edition = null;
const reads = [];
stub('next/navigation', { redirect: url => { throw Error('redirect ' + url); } });
stub('../src/components/AppHeader', { AdminPageLayout: ({ children }) => React.createElement('main', null, children) });
stub('../src/lib/data', {
  getIsAdmin: async () => admin,
  getEnvironments: async () => { reads.push('environments'); return environments; },
  getAdminArchetypes: async () => { reads.push('decks'); return decks; },
  getDeckSuggestionsForAdmin: async () => { reads.push('suggestions'); return [{status:'pending'}, {status:'approved'}]; }
});
stub('../src/lib/creator/server', {
  creatorClient: async () => ({ client: {
    from(table) {
      assert.equal(table, 'environment_review_member_releases');
      return { select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ data:null }) };
    }
  } })
});
stub('../src/lib/environment-review/workflow', { publicationFor: async () => edition, checkDb() {} });
stub('../src/components/environment-review/ReviewReport', { ReviewReport: () => null });
stub('../src/components/environment-review/MemberReleaseControls', { MemberReleaseControls: () => null });
const Home = require('../src/app/admin/page').default;
const Review = require('../src/app/admin/environment-review/page').default;
async function render(page, params = {}) {
  reads.length = 0;
  return renderToStaticMarkup(await page({ searchParams: Promise.resolve(params) }));
}

test('only admins read dashboard data or open review controls', async () => {
  admin = false;
  try {
    for (const page of [Home, Review]) {
      await assert.rejects(() => render(page), /redirect \/$/);
      assert.deepEqual(reads, []);
    }
  } finally { admin = true; }
});

test('dashboard keeps environment OBS and direct links to each admin task', async () => {
  environments = [{ id: 'a', name: 'テスト環境', created_at: '2026-12-01', allow_match_input: true }];
  const html = await render(Home);
  assert.match(html, /未処理 1件/);
  assert.match(html, /有効 3 /);
  assert.match(html, /全4件/);
  for (const path of ['environment-review','environment-review?view=report','environment-review?view=reports',
    'editorial','creator','creator/obs-sets']) {
    assert.ok(html.includes('href="/admin/' + path + '"'), path);
  }
  assert.match(html, /href="\/admin\/obs\/environment\?environment=a&amp;period=/);
  assert.match(html, /Tier表・相関図/);
  assert.doesNotMatch(html, /PNG保存|メーカー|画像ライブラリ|creator\/(tier|correlation|images)/);
});

test('only a confirmed current environment links to automatic views without pinning a stale edition', async () => {
  environments = [
    { id:'current', name:'現行', created_at:'2026-12-01', allow_match_input:true },
    { id:'past', name:'過去', created_at:'2026-11-01', allow_match_input:false }
  ];
  const report = environment => render(Review, { view: 'report', environment });
  assert.doesNotMatch(await report('current'), /\/admin\/creator/);
  edition = { run_id:'test-run' };
  const current = await report('current');
  for (const view of ['tier', 'correlation']) {
    assert.ok(current.includes('href="/admin/creator?view=' + view + '"'));
  }
  assert.doesNotMatch(current, /test-run|確定版から作成/);
  assert.doesNotMatch(await report('past'), /\/admin\/creator/);
  environments[0].allow_match_input = false;
  assert.doesNotMatch(await report('current'), /\/admin\/creator/);
  const gap = await render(Home);
  assert.match(gap, /受付中の環境なし/);
  assert.doesNotMatch(gap, /href="\/admin\/obs\/environment/);
  edition = null;
});

test('existing action notices and filtered bookmarks open their own editor', async () => {
  assert.equal(getAdminNavigation({notice:'environments_updated'}).section, 'environments');
  assert.equal(getAdminNavigation({notice:'create_failed'}).deckSection, 'create');
  assert.equal(getAdminNavigation({notice:'suggestion_approved'}).deckSection, 'suggestions');
  const html = await render(Home, { q:' aF ', class:'ネメシス', active:'active' });
  assert.deepEqual(reads, ['decks']);
  assert.match(html, /1 \/ 4件/);
  assert.match(html, /data-batch-id="3"/);
  assert.doesNotMatch(html, /data-batch-id="[124]"/);
});

test('switching environments retains the chosen release or weekly report view', async () => {
  environments = [];
  for (const view of ['report','reports']) {
    const html = await render(Review, { view });
    assert.ok(html.includes('name="view" value="' + view + '"'));
  }
});
