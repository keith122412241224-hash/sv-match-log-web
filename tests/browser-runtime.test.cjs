/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launchOptions, loadChromium } = require('./browser-runtime.cjs');
const { readFixtureText } = require('./read-fixture-text.cjs');

test('Chromium and Edge keep separate executable choices and sandboxing', t => {
  const previous = [process.env.CHROME_EXECUTABLE, process.env.EDGE_EXECUTABLE];
  const names = ['CHROME_EXECUTABLE', 'EDGE_EXECUTABLE'];
  t.after(() => names.forEach((name, i) => {
    if (previous[i] === undefined) delete process.env[name];
    else process.env[name] = previous[i];
  }));
  for (const name of names) delete process.env[name];
  assert.deepEqual(launchOptions(), { headless: true, chromiumSandbox: true });
  process.env.CHROME_EXECUTABLE = path.resolve('chromium');
  process.env.EDGE_EXECUTABLE = path.resolve('edge');
  for (const [edge, executablePath] of [[false, process.env.CHROME_EXECUTABLE], [true, process.env.EDGE_EXECUTABLE]]) {
    assert.deepEqual(launchOptions({ edge }), {
      headless: true, chromiumSandbox: true, executablePath
    });
  }
});

for (const [name, encoding, bom] of [
  ['UTF-8', 'utf8', ''], ['UTF-8 BOM', 'utf8', '\uFEFF'], ['UTF-16LE BOM', 'utf16le', '\uFEFF']
]) {
  test(name + ' preserves Japanese fixture JSON', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'svml-encoding-'));
    t.after(() => fs.rmSync(directory, { recursive: true }));
    const file = path.join(directory, 'fixture.json');
    fs.writeFileSync(file, bom + '{"name":"合成デッキ"}\r\n', encoding);
    assert.deepEqual(JSON.parse(readFixtureText(file)), { name: '合成デッキ' });
  });
}

test('historical CLI runners honor an explicit binary and the OS default', t => {
  const { localTool } = require('./local-tool-path.cjs');
  const name = 'SVML_SYNTHETIC_TOOL';
  const previous = process.env[name];
  t.after(() => {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  });
  delete process.env[name];
  const legacy = 'build/tools/local.exe';
  assert.equal(localTool(name, 'local', legacy), process.platform === 'win32'
    ? path.resolve(__dirname, '..', legacy) : 'local');
  process.env[name] = path.resolve('synthetic-tool');
  assert.equal(localTool(name, 'local', legacy), process.env[name]);
});

test('explicit Playwright module overrides the installed historical module', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svml-playwright-'));
  const previous = process.env.PLAYWRIGHT_MODULE;
  t.after(() => {
    if (previous === undefined) delete process.env.PLAYWRIGHT_MODULE;
    else process.env.PLAYWRIGHT_MODULE = previous;
    fs.rmSync(dir, { recursive: true });
  });
  for (const name of ['explicit', 'historical']) {
    fs.writeFileSync(path.join(dir, name + '.cjs'), 'exports.chromium = ' + JSON.stringify(name));
  }
  const historical = path.join(dir, 'historical.cjs');
  delete process.env.PLAYWRIGHT_MODULE;
  assert.equal(loadChromium(historical), 'historical');
  process.env.PLAYWRIGHT_MODULE = path.join(dir, 'explicit.cjs');
  assert.equal(loadChromium(historical), 'explicit');
});
