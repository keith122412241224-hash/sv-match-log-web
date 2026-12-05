/* eslint-disable @typescript-eslint/no-require-imports */
// Historical scope tests compare their own changes against the exact reviewed SEO delta.
const fs = require('node:fs');
const cp = require('node:child_process');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const files = require('./fixtures/public-seo-hashes.json');
const base = 'ebc0e64cdeec22cff2b66ac7a76ecf3d0c792d7c';
const originals = new Map();
function read(file, source = fs.readFileSync(file, 'utf8')) {
  if (!Object.hasOwn(files, file)) return source;
  const hash = crypto.createHash('sha256').update(source.replaceAll('\r\n', '\n')).digest('hex');
  assert.equal(hash, files[file].hash, 'unreviewed public SEO change: ' + file);
  if (files[file].added) return '';
  if (!originals.has(file)) originals.set(file, cp.execFileSync('git', ['show', base + ':' + file], {encoding:'utf8', windowsHide:true}).replaceAll('\r\n','\n'));
  return originals.get(file);
}
function verify() { Object.keys(files).forEach(file => read(file)); }
const added = Object.keys(files).filter(file => files[file].added);
module.exports = {files, added, read, verify};
