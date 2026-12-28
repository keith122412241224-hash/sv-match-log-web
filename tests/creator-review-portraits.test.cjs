/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { CreatorError } = require('../src/lib/creator/server');

let role = 'admin';
const called = [];
const key = require.resolve('../src/lib/creator/server');
require.cache[key].exports = {
  CreatorError,
  async creatorClient() {
    if (role !== 'admin') throw new CreatorError('denied', role === 'member' ? 403 : 401);
    return { client: new Proxy({}, { get: (_,k) => { called.push(k); throw Error('unexpected access'); } }) };
  }
};
const { GET, POST } = require('../src/app/admin/creator/api/route');

test('old admin tabs cannot upload images, save a portrait or mutate any creator work', async () => {
  for (const action of ['save-review-portraits', 'upload', 'save', 'save-correlation', 'save-obs-set', 'delete']) {
    const body = { async json() { called.push(action); return {action}; }, async formData() { called.push(action); } };
    const response = await POST(body);
    assert.equal(response.status, 410);
    assert.match((await response.json()).error, /手動.*終了/);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  assert.equal((await GET()).status, 410);
  assert.deepEqual(called, []);
});

test('retired library endpoints still reject guests and non-admin accounts before data access', async () => {
  for (const [user, status] of [['guest',401],['member',403]]) {
    role = user;
    for (const method of [GET, POST]) assert.equal((await method()).status, status);
  }
  assert.deepEqual(called, []);
});
