/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { filterPageview } = require('../src/components/SiteAnalytics');

const origin = 'https://fixture.example';
function run(path, referrer = '', type = 'pageview') {
  global.window = { location: { origin } };
  global.document = { referrer };
  try {
    return filterPageview({ type, url: origin + path });
  } finally {
    delete global.window;
    delete global.document;
  }
}

test('measures fixed paths without query, fragment or custom event data', () => {
  assert.deepEqual(run('/analysis?email=synthetic%40example.test#token'), { type: 'pageview', url: origin + '/analysis' });
  assert.equal(run('/analysis', '', 'event'), null);
  assert.equal(run('/terms', 'https://search.example/').url, origin + '/terms');
});

test('omits auth, dynamic and unrecognized paths', () => {
  for (const path of ['/auth/confirm?code=fixture', '/login?message=fixture', '/auth/reset-password', '/admin', '/admin/obs/tier/fixture', '/synthetic%40example.test']) {
    assert.equal(run(path), null);
  }
});

test('omits events with potentially identifying referring URLs', () => {
  for (const ref of ['https://search.example/path', 'https://search.example/?code=fixture', origin + '/?token_hash=fixture', origin + '/#fixture', 'invalid']) {
    assert.equal(run('/privacy', ref), null);
  }
});

test('documents the pageview boundary for the public views and guest shortcuts', () => {
  for (const path of ['/', '/guide', '/guest', '/privacy', '/terms', '/matches', '/decks', '/analysis', '/matrix', '/environment']) {
    assert.equal(run(path + '?environment=synthetic#section')?.url, origin + path);
  }
  for (const tab of ['input', 'analysis', 'matrix']) {
    assert.equal(run('/guest?tab=' + tab)?.url, origin + '/guest');
  }
  assert.equal(run('/?view=tier#public-tier-heading')?.url, origin + '/tier');
  for (const path of ['/?view=other', '/?view=tier&view=tier', '/?environment=tier']) {
    assert.equal(run(path)?.url, origin + '/');
  }
  for (const path of ['/meta', '/matchups', '/reports', '/cards']) {
    assert.deepEqual(run(path + '?keyword=synthetic#search'), { type: 'pageview', url: origin + path });
  }
});

test('pageview categories do not contain individual guide, article or report names', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  for (const [category, paths] of [
    ['/reports/detail', ['/reports/2026-12-15-deck-comparison', '/reports/2026-12-12-' + id, '/reports/article-' + id]],
    ['/deck-guides/detail', ['/deck-guides/spell-witch', '/deck-guides/combo-elf']]
  ]) {
    for (const path of [...paths, category]) {
      assert.deepEqual(run(path + '?tab=reports&environment=' + id + '#content'), { type: 'pageview', url: origin + category });
    }
  }
  for (const path of ['/reports/example', '/reports/article-invalid', '/reports/new/preview', '/deck-guides/unknown',
    '/deck-guides/combo-elf/private', '/deck-guides/name%40example.test', '/environment/reports', '/admin?view=tier']) {
    assert.equal(run(path), null, path);
  }
  assert.equal(run('/cards', origin + '/deck-guides/spell-witch'), null);
  assert.equal(run('/meta', origin + '/admin'), null);
});
