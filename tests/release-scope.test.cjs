/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { changedPaths, checkPaths } = require('./verify-scope.cjs');

test('scope checks literal files and directory boundaries, including new SQL and dependency changes', () => {
  const paths = ['tests/a', 'docs/仕様 書.md', 'src/app/page.tsx', 'tests-old/a', 'docs/仕様 書.md.bak',
    'package-lock.json', 'supabase/migrations/new.sql'];
  assert.deepEqual(checkPaths(paths, ['tests/', 'docs/仕様 書.md']), paths.slice(2).sort());
  assert.deepEqual(checkPaths(['tests/a', 'docs/a'], ['tests/', 'docs/']), []);
  assert.deepEqual(checkPaths(['tests/a'], ['tests']), ['tests/a']);
});

test('a move out of scope and untracked names are checked even with whitespace or newlines', () => {
  const sha = '1'.repeat(40);
  const calls = [];
  const paths = changedPaths('main', args => {
    calls.push(args);
    return Buffer.from(['\n', sha + '\n', 'tests/日本 語.js\0src/moved.js\0', 'src/first\nsecond.ts\0'][calls.length-1]);
  });
  assert.deepEqual(calls, [
    ['rev-parse', '--show-prefix'],
    ['rev-parse', '--verify', '--end-of-options', 'main^{commit}'],
    ['diff', '--no-renames', '--name-only', '-z', sha, '--'],
    ['ls-files', '--others', '--exclude-standard', '-z', '--']
  ]);
  assert.deepEqual(checkPaths(paths, ['tests/']), ['src/first\nsecond.ts', 'src/moved.js']);
});

test('an invalid revision, missing history or ambiguous allowlist cannot return a pass', () => {
  for (const bad of [[], [''], ['/'], ['./'], ['tests//'], ['tests/../'], ['C:\\work']]) {
    assert.throws(() => checkPaths([], bad));
  }
  for (const base of [undefined, '', '--help']) assert.throws(() => changedPaths(base), /base commit/);
  assert.throws(() => changedPaths('missing', () => { throw Error('missing history'); }), /missing history/);
  assert.throws(() => changedPaths('main', () => Buffer.from('src/\n')), /repository root/);
});
