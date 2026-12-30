/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');

// Compare raw SQL bytes, including line endings, as checked out via .gitattributes.
// Add a new entry only after reviewing a new migration. Never refresh old hashes.
const hashes = require('./fixtures/migration-sha256.json');
const migrations = 'supabase/migrations';
const archive = 'supabase/legacy-migrations/pre-baseline';
const sqlFiles = directory => fs.readdirSync(directory).filter(n => /\.sql$/i.test(n)).sort();
const digest = data => createHash('sha256').update(data).digest('hex');

test('fresh installs discover every reviewed migration once, in timestamp order', () => {
  const files = sqlFiles(migrations);
  assert.deepEqual(files, Object.keys(hashes));
  assert.equal(files[0], '20260928010000_production_baseline.sql');
  assert.equal(new Set(files.map(name => name.slice(0, 14))).size, files.length);
  for (const file of files) assert.match(file, /^\d{14}_[a-z0-9_]+\.sql$/);
});

for (const [file, expected] of Object.entries(hashes)) {
  test('applied migration is immutable: ' + file, () => {
    assert.equal(digest(fs.readFileSync(migrations + '/' + file)), expected);
  });
}

test('the 16 archived migrations are complete and separate from the fresh install', () => {
  const manifest = require('../supabase/legacy-migrations/pre-baseline/manifest.json');
  assert.equal(manifest.length, 16);
  assert.deepEqual(sqlFiles(archive), manifest.map(item => item.name).sort());
  for (const { name, sha256 } of manifest) {
    assert.equal(digest(fs.readFileSync(archive + '/' + name)), sha256, name);
    assert.ok(!Object.hasOwn(hashes, name));
  }
});

test('the original weekly report comparison remains independent of the current implementation', () => {
  const reference = fs.readFileSync('tests/fixtures/weekly-report-e430a56.ts', 'utf8').replaceAll('\r\n', '\n');
  assert.equal(digest(reference), '92bb5b07dbcf2a131b2674e5bed86efe4fcfc60c09c011afeb4370677817a6fb');
  const migration = fs.readFileSync(archive + '/014_period_report_aggregates_v1.sql','utf8').replace(/--[^\n]*/g,'');
  assert.doesNotMatch(migration, /\b(create\s+(?:table|index|policy|type)|alter\s+(?:table|policy)|drop|insert|update|delete|truncate)\b/i);
  assert.equal((migration.match(/create or replace function/g) || []).length, 1);
});
