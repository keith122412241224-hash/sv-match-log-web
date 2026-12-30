/* eslint-disable @typescript-eslint/no-require-imports */
// PR review aid. The reviewer supplies the starting revision and permitted paths.
// Paths are literal repository-relative names. Only a trailing slash allows a subtree.
const { execFileSync } = require('node:child_process');
const { TextDecoder } = require('node:util');

function checkPaths(paths, allowed) {
  if (!allowed.length) throw new Error('Supply the reviewed paths.');
  for (const name of allowed) {
    const parts = name.replace(/\/$/, '').split('/');
    if (name.includes('\\') || parts.some(part => !part || part === '.' || part === '..')) {
      throw new Error('Invalid allowed path: ' + JSON.stringify(name));
    }
  }
  return [...new Set(paths)].filter(path =>
    !allowed.some(name => name.endsWith('/') ? path.startsWith(name) : path === name)
  ).sort();
}

function changedPaths(base, run = args => execFileSync('git', args, { maxBuffer: 32 * 1024 * 1024 })) {
  if (!base || base.startsWith('-')) throw new Error('A base commit is required.');
  const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  if (decode(run(['rev-parse', '--show-prefix'])).trim()) throw new Error('Run from the repository root.');
  const sha = decode(run(['rev-parse', '--verify', '--end-of-options', base + '^{commit}'])).trim();
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('Cannot resolve the base commit.');
  const names = args => decode(run(args)).split('\0').filter(Boolean);
  return [
    ...names(['diff', '--no-renames', '--name-only', '-z', sha, '--']),
    ...names(['ls-files', '--others', '--exclude-standard', '-z', '--'])
  ];
}

if (require.main === module) {
  const [base, ...allowed] = process.argv.slice(2);
  const paths = changedPaths(base);
  const outside = checkPaths(paths, allowed);
  if (outside.length) {
    console.error('Changes outside the approved paths:', JSON.stringify(outside));
    process.exitCode = 1;
  } else {
    console.log('Scope verified:', new Set(paths).size, 'paths');
  }
}
module.exports = { changedPaths, checkPaths };
