/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');

function stub(path, exports) {
  const id = require.resolve(path);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

let role = 'admin';
const calls = [];
let edition, onRead;
const environment = { id: 'current', created_at: '2026-12-24T12:00:00Z', allow_match_input: true };
const future = { id: 'next', created_at: '2026-12-25T12:00:00Z', allow_match_input: false };
const client = {};
const { CreatorError } = require('../src/lib/creator/server');
stub('../src/lib/creator/server', {
  CreatorError, async creatorClient() {
    if (role !== 'admin') throw new CreatorError('ログインしてください', role === 'member' ? 403 : 401);
    return { client };
  }
});
stub('../src/lib/data', { getEnvironments: async () => { calls.push('environments'); return [future, environment]; } });
stub('../src/lib/environment-review/workflow', {
  publicationFor: async (db, env) => {
    assert.equal(db, client);
    calls.push(env);
    onRead?.();
    return edition;
  }
});
const { GET } = require('../src/app/admin/creator/review/route');

test('no review data is read by a guest or non-admin, and responses are not cacheable', async () => {
  for (const [user, status] of [['guest', 401], ['member', 403]]) {
    role = user;
    const result = await GET();
    assert.equal(result.status, status);
    assert.match(result.headers.get('cache-control'), /no-store/);
    assert.deepEqual(calls, []);
  }
  role = 'admin';
});

test('uses only the current confirmed edition and never falls back to an archived environment', async () => {
  calls.length = 0;
  edition = null;
  assert.equal((await GET()).status, 404);
  assert.deepEqual(calls, ['environments', 'current']);
  edition = { run_id: 'current-run', as_of: '2026-12-25T13:00:00Z', payload: {
    snapshot: { environmentId: 'previous', environmentName: '検証用', decks: [], privateText: 'internal' },
    evaluation: { decks: [], pairs: [] }
  }};
  assert.equal((await GET()).status, 409);
  edition.payload.snapshot.environmentId = 'current';
  const response = await GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await response.json(), { runId: edition.run_id, asOf: edition.as_of, environmentName:'検証用', decks:[], pairs:[] });
});

test('review route stops before reading an expired publication and refuses a handover during a read', async t => {
  const boundary = Date.parse('2026-12-30T17:00:00+09:00');
  let now = boundary - 1;
  t.mock.method(Date, 'now', () => now);
  t.after(() => { delete environment.match_input_end_at; onRead = undefined; });
  environment.match_input_end_at = new Date(boundary).toISOString();
  onRead = () => { now = boundary; };
  calls.length = 0;
  assert.equal((await GET()).status,409);
  assert.deepEqual(calls, ['environments','current']);
  calls.length = 0;
  const result = await GET();
  assert.equal(result.status, 404);
  assert.match((await result.json()).error, /受付中の環境がありません/);
  assert.deepEqual(calls, ['environments']);
});
