/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');

function stub(path, exports) {
  const id = require.resolve(path);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

let role = 'admin';
const calls = [];
let edition;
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
