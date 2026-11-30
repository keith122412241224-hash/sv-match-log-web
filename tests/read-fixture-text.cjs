/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');

// PowerShell 5.1 redirects text as UTF-16LE; Node and PowerShell 7 use UTF-8.
function readFixtureText(file) {
  const bytes = fs.readFileSync(file);
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf16le' : 'utf8';
  return bytes.toString(encoding).replace(/^\uFEFF/, '');
}

module.exports = { readFixtureText };
