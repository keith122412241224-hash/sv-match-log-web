/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { buildWinRateMatrix } = require('../src/lib/analytics');
const { parseMatchupAggregates, buildWinRateMatrixFromAggregates } = require('../src/lib/matchup-aggregates');

const decks = ['B', 'A', 'C'].map(id => ({ id, name: 'Same name', class_name: 'エルフ' }));
const group = (myDeckId, opponentDeckId, total, wins) => ({ myDeckId, opponentDeckId, total, wins });
const payload = groups => ({ version: 1, totalMatches: groups.reduce((n, g) => n + g.total, 0), groups });

test('matrix presentation matches the untouched production implementation at every count and color boundary', () => {
  for (const total of [0, 1, 4, 5, 19, 20, 21, 100]) {
    for (let wins = 0; wins <= total; wins++) {
      const matches = Array.from({ length: total }, (_, i) => ({ my_deck_id: 'A', opponent_deck_id: 'B', result: i < wins ? 'win' : 'lose' }));
      const result = payload(total ? [group('A', 'B', total, wins)] : []);
      assert.deepEqual(buildWinRateMatrixFromAggregates(parseMatchupAggregates(result), decks, decks), buildWinRateMatrix(matches, decks, decks));
    }
  }
});

test('unknown and null groups retain registered totals without adding visible decks or changing order', () => {
  const result = payload([group(null, 'B', 1, 0), group('unknown', 'B', 2, 1), group('A', 'A', 3, 2)]);
  const rows = buildWinRateMatrixFromAggregates(parseMatchupAggregates(result), decks, decks);
  assert.equal(result.totalMatches, 6);
  assert.deepEqual(rows.map(row => row.myDeck.id), ['B', 'A', 'C']);
  assert.deepEqual(rows[0].cells.map(cell => cell.opponentDeckId), ['B', 'A', 'C']);
  assert.equal(rows.flatMap(row => row.cells).length, 9);
  assert.equal(rows[1].cells[1].total, 3);
  assert.equal(rows[1].cells[1].wins, 2);
  assert.equal(rows[0].cells[0].winRate, null);
});

test('RPC response validation distinguishes true zero from errors, truncation and unsafe counts', () => {
  assert.deepEqual(parseMatchupAggregates(payload([])), payload([]));
  for (const value of [null, [], {}, { version: 2, totalMatches: 0, groups: [] },
    { version: 1, totalMatches: 1, groups: [] },
    payload([group('A', 'B', 1, 2)]), payload([group('A', 'B', 0, 0)]),
    payload([group('A', 'B', -1, 0)]), payload([group('A', 'B', 1.5, 1)]),
    payload([group('A', 'B', 1, 1), group('A', 'B', 1, 0)]),
    payload([group(undefined, 'B', 1, 1)]), payload([group('', 'B', 1, 1)]),
    payload([group('A', 'B', Number.MAX_SAFE_INTEGER + 1, 1)]),
    { version: 1, totalMatches: 0, groups: [null] },
    { version: 1, totalMatches: '0', groups: [] }]) {
    assert.throws(() => parseMatchupAggregates(value), /相性表データ/);
  }
});

let user = { id: 'owner' };
let admin = false;
let response = { data: payload([]), error: null };
let calls = [];
let activeDecks = decks;
const newEnvironment = '00000000-0000-4000-8000-000000000100';
const mock = (relative, exports) => {
  const filename = require.resolve(relative);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
};
mock('../src/lib/data', {
  getCurrentUser: async () => user,
  getIsAdmin: async () => admin,
  getEnvironments: async () => [{ id: 'old', created_at: '2020-01-01' }, { id: newEnvironment, created_at: '2021-01-01' }],
  getDecks: async () => decks,
  getActiveArchetypes: async () => activeDecks,
  getMatches: () => { throw new Error('Matrix must not fetch raw matches'); }
});
mock('../src/lib/supabase/server', { createSupabaseServerClient: async () => ({
  rpc: async (...args) => { calls.push(args); if (response instanceof Error) throw response; return response; },
  from: () => { throw new Error('No raw table reads in aggregate loader'); }
}) });
mock('../src/components/AppShell', { AppShell: ({ children }) => React.createElement('main', null, children) });
mock('next/navigation', { redirect: url => { throw new Error(url); } });
const { GET } = require('../src/app/api/environment/matrix/route');
const measured = (extra = '') => GET(new Request('https://example.test/api/environment/matrix?environment=' + newEnvironment + extra));
const { getMatchupAggregates } = require('../src/lib/matchup-data');
const MatrixPage = require('../src/app/matrix/page').default;

test('aggregate loader makes one RPC, no raw fallback, and preserves anonymous page behavior', async () => {
  calls = [];
  response = { data: payload([group('A', 'B', 10000, 5000)]), error: null };
  assert.equal((await getMatchupAggregates('environment', true)).totalMatches, 10000);
  assert.deepEqual(calls, [['get_matchup_aggregates_v1', { p_environment_id: 'environment', p_include_all_users: true }]]);
  calls = [];
  user = null;
  assert.deepEqual(await getMatchupAggregates(), payload([]));
  assert.equal(calls.length, 0);
  user = { id: 'owner' };
});

test('RPC failures propagate instead of displaying a successful empty matrix', async () => {
  user = { is_anonymous: false };
  for (response of [{ data: null, error: { code: '42883' } }, { data: null, error: null }, new Error('network failed')]) {
    await assert.rejects(() => getMatchupAggregates());
    assert.equal((await measured()).status, 503);
  }
  response = { data: payload([]), error: null };
});

test('member matrix uses one member RPC, preserves active-deck fallback and sorts by actual encounters', async () => {
  response = { data: payload([group('B', 'A', 3, 1), group('A', 'B', 7, 5)]), error: null };
  for (const isAdmin of [false, true]) {
    admin = isAdmin;
    user = { id: isAdmin ? 'admin' : 'owner', is_anonymous: false };
    for (const archetypes of [decks.slice(1), []]) {
      activeDecks = archetypes.map(d => ({ ...d, privateField: 'redacted' }));
      calls = [];
      const reply = await measured();
      assert.equal(reply.status, 200);
      assert.equal(reply.headers.get('cache-control'), 'private, no-store');
      const { rows, environment, retrievedAt } = await reply.json();
      assert.equal(environment, newEnvironment);
      assert.ok(Number.isFinite(Date.parse(retrievedAt)));
      assert.deepEqual(calls, [['get_member_matchup_aggregates_v1', { p_environment_id: newEnvironment, p_rank_filters: require('../src/lib/rank-selection').RANK_ATOMS }]]);
      const visible = archetypes.length ? archetypes : decks;
      assert.deepEqual(rows, require('../src/lib/environment-matrix').buildEnvironmentMatrix(response.data, visible));
    }
  }
  calls = [];
  await measured('&ranks=d,aa');
  assert.deepEqual(calls[0][1].p_rank_filters, ['d','aa']);
});

test('member matrix denies guests, invalid ranks, repeated parameters and scope changes without querying', async () => {
  calls = [];
  for (user of [null, {}, {is_anonymous:true}]) assert.equal((await measured()).status, 401);
  user = { is_anonymous:false };
  for (const extra of ['&ranks=', '&rank=unknown', '&ranks=a&ranks=b', '&rank=all&ranks=a', '&environment=old', '&scope=all']) {
    assert.equal((await measured(extra)).status, 400);
  }
  assert.deepEqual(calls, []);
});

test('bookmarks preserve scope, environment and ranks without executing a second aggregate', async () => {
  calls = [];
  for (const [who, scope, expected] of [
    [null, undefined, '/login'], [{is_anonymous:true}, 'all', '/analysis'],
    [{is_anonymous:false}, undefined, '/environment'], [{is_anonymous:false}, 'all', '/environment'],
    [{is_anonymous:false}, 'mine', '/analysis']
  ]) {
    user = who;
    await assert.rejects(() => MatrixPage({searchParams:Promise.resolve({scope, ranks:'d,aa'})}), e => {
      const url = new URL(e.message,'https://example.test');
      assert.equal(url.pathname,expected);
      if (who) {
        assert.equal(url.searchParams.get('environment'),newEnvironment);
        assert.equal(url.searchParams.get('ranks'),'d,aa');
        assert.equal(url.hash,expected === '/analysis' ? '#personal-matrix' : '#measured-matrix');
        if (expected === '/analysis') assert.equal(url.searchParams.get('scope'),'mine');
        else assert.equal(url.searchParams.get('tab'),'review');
      }
      return true;
    });
  }
  await assert.rejects(() => MatrixPage({ searchParams:Promise.resolve({ environment:'old',scope:'mine' }) }), /environment=old/);
  assert.deepEqual(calls, []);
});

test('matrix rejects an explicit invalid environment without silently loading the default', async () => {
  calls = [];
  const html = renderToStaticMarkup(await MatrixPage({ searchParams: Promise.resolve({ environment: 'invalid' }) }));
  assert.match(html, /role="alert"/); assert.match(html, /環境の指定が不正/); assert.deepEqual(calls, []);
});
