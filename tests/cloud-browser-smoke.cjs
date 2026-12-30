/* eslint-disable @typescript-eslint/no-require-imports */
// Real Auth, Next.js and Postgres in a dedicated, otherwise empty E-03 dev stack.
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { loadChromium, launchOptions } = require('./browser-runtime.cjs');
const { choose } = require('./deck-select-dialog.browser.cjs');
const { verifyMatchActionsRefresh } = require('./match-actions-refresh.browser.cjs');

const origin = 'http://127.0.0.1:3100';
const root = path.resolve(__dirname, '..');
function fixture(...args) {
  const pythonArgs = ['-B', 'scripts/browser_fixture.py', ...args];
  if (process.platform !== 'win32') {
    execFileSync('python3', pythonArgs, { cwd: root, stdio: 'inherit' });
    return;
  }
  // Run Windows Node on the actual WSL checkout that owns the E-03 stack.
  const unc = /^\\\\(?:wsl\.localhost|wsl\$)\\([^\\]+)\\(.+)$/i.exec(root);
  assert.ok(unc, 'Run Windows Node with the test path under \\\\wsl.localhost\\<distro>\\<checkout>.');
  const command = ['python3', ...pythonArgs];
  if (process.env.SVML_WSL_NODE_BIN) {
    const bin = process.env.SVML_WSL_NODE_BIN;
    assert.ok(path.posix.isAbsolute(bin) && !bin.includes(':'));
    command.unshift('env', 'PATH=' + bin + ':/usr/local/bin:/usr/bin:/bin');
  }
  execFileSync('wsl.exe', ['--distribution', unc[1], '--cd', '/' + unc[2].split('\\').join('/'),
    '--exec', ...command], { stdio: 'inherit', windowsHide: true });
}

async function checkBrowserOrigin(context) {
  const marker = 't05-' + randomUUID() + '.txt';
  const filename = path.join(root, 'public', marker);
  const nonce = randomBytes(24).toString('hex');
  fs.writeFileSync(filename, nonce, { flag: 'wx' });
  try {
    const response = await context.request.get(origin + '/' + marker, { maxRedirects: 0 });
    assert.equal(response.status(), 200);
    assert.equal(await response.text(), nonce);
  } finally {
    fs.unlinkSync(filename);
  }
}

async function checkWidth(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal overflow');
}

let stage = 'E-03 preflight';
async function run() {
  fixture();
  stage = 'Chromium sandbox startup (check Playwright and its executable)';
  const browser = await loadChromium().launch(launchOptions({ preferWindowsEdge: true }));
  try {
    stage = 'synthetic signup and login';
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1365, height: 844 } });
    context.setDefaultTimeout(45000);
    let pageErrors = 0;
    context.on('page', p => p.on('pageerror', () => { pageErrors++; }));
    await checkBrowserOrigin(context);
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin === origin || url.origin === 'http://127.0.0.1:55321' ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    const email = 't05-' + randomUUID().replaceAll('-', '') + '@example.test';
    const password = randomBytes(24).toString('base64url');
    await page.goto(origin + '/login');
    await page.getByRole('link', { name: '無料で新規登録' }).click();
    for (const label of ['新規登録', 'ログイン']) {
      const form = page.locator('form').filter({ has: page.getByRole('button', { name: label, exact: true }) });
      await form.locator('[name=email]').fill(email);
      await form.locator('[name=password]').fill(password);
      await form.getByRole('button', { name: label, exact: true }).click();
      if (label === '新規登録') {
        await page.waitForURL(origin + '/login?notice=confirm-email');
        await page.getByRole('heading', { name: '確認メールをご確認ください' }).waitFor();
        fixture('--member', email);
      } else {
        await page.waitForURL(origin + '/');
      }
    }
    stage = 'match input';
    await page.goto(origin + '/matches');
    await choose(page, '使用デッキ', 'T05 A', 'エルフ');
    await choose(page, '相手デッキ', 'T05 B', 'ロイヤル');
    await page.getByRole('button', { name: '先攻', exact: true }).click();
    await page.getByRole('button', { name: '勝ち', exact: true }).click();
    await page.getByRole('button', { name: '保存してホームへ' }).click();
    await page.waitForURL(origin + '/');
    fixture('--member', email, '--date-match');
    stage = 'match edit and refresh';
    const actions = page.getByRole('button', { name: '戦績の操作', exact: true });
    await actions.click();
    await page.getByRole('dialog').getByRole('button', { name: '編集', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: '負け', exact: true }).click();
    await dialog.getByRole('button', { name: '変更を保存' }).click();
    await page.getByRole('status').filter({ hasText: '戦績を更新しました' }).waitFor();
    await verifyMatchActionsRefresh(context, origin);
    for (const width of [390, 1365]) {
      await page.setViewportSize({ width, height: 844 });
      stage = 'home periods and unpublished review at ' + width;
      await page.goto(origin + '/');
      const periods = page.getByRole('region', { name: '自分の戦績' });
      await periods.getByRole('button', { name: '環境全体', exact: true }).click();
      await periods.getByRole('heading', { name: /この環境の戦績.*1戦/ }).waitFor();
      assert.match((await periods.innerText()).replace(/\s/g, ''), /0勝1敗/);
      await page.getByRole('link', { name: '対面ごとに比較する' }).click();
      await page.locator('#personal-review').getByText(/まだ公開されていません/).waitFor();
      assert.equal(new URL(page.url()).hash, '#personal-review');
      await checkWidth(page);
      stage = 'analysis at ' + width;
      await page.goto(origin + '/analysis');
      await page.getByText(/対象登録戦績: 1件/).waitFor();
      await checkWidth(page);
      stage = 'directional matrix at ' + width;
      await page.goto(origin + '/matrix?scope=mine');
      await page.getByRole('heading', { name: '自分の対面勝率表', exact: true }).waitFor();
      const destination = new URL(page.url());
      assert.equal(destination.pathname, '/analysis');
      assert.equal(destination.hash, '#personal-matrix');
      assert.equal(destination.searchParams.get('scope'), 'mine');
      assert.equal(await page.getByRole('button', { name: /PNG/ }).count(), 0);
      const row = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: /T05 A/ }) });
      await row.getByRole('cell', { name: /0%.*0勝\s*\/\s*1戦/ }).waitFor();
      const reverse = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: /T05 B/ }) });
      assert.equal(await reverse.getByRole('cell', { name: '未対戦', exact: true }).count(), 2);
      await checkWidth(page);
      stage = 'environment at ' + width;
      await page.goto(origin + '/environment?period=all');
      await page.getByRole('heading', { name: '遭遇率TOP5' }).waitFor();
      await page.getByRole('heading', { name: '勝率TOP5' }).waitFor();
      stage = 'environment registered match count at ' + width;
      await page.getByRole('region', { name: '集計条件' }).getByText('1件', { exact: true }).waitFor();
      stage = 'environment document width at ' + width;
      await checkWidth(page);
    }
    stage = 'delete the synthetic member match';
    await page.goto(origin + '/');
    const match = page.locator('article:visible, tbody tr:visible')
      .filter({ hasText: 'T05 A' }).filter({ hasText: 'T05 B' });
    assert.equal(await match.count(), 1);
    await match.getByRole('button', { name: '戦績の操作', exact: true }).click();
    await dialog.getByRole('button', { name: '削除', exact: true }).click();
    await dialog.getByRole('button', { name: '削除する', exact: true }).click();
    // The period card and the recent list each show the empty message.
    const empty = page.getByRole('region', { name: '自分の戦績' })
      .getByText('この環境の戦績はまだありません。', { exact: true });
    await empty.waitFor();
    await page.reload();
    await empty.waitFor();
    assert.equal(await actions.count(), 0);
    assert.equal(await page.getByRole('link', { name: '対面ごとに比較する' }).count(), 0);
    await page.goto(origin + '/analysis');
    await page.getByText(/対象登録戦績: 0件/).waitFor();
    stage = 'logout';
    await page.getByRole('button', { name: 'ログアウト', exact: true }).click();
    await page.waitForURL(origin + '/login');
    await page.goto(origin + '/environment');
    await page.waitForURL(url => url.origin === origin && url.pathname === '/login');
    assert.equal(pageErrors, 0, 'uncaught JavaScript errors');
    console.log('PASS: signup/login/logout, match CRUD and refresh, analysis, matrix, environment, PC/mobile layout');
  } finally {
    await browser.close();
  }
}
// Playwright's action traces can include form values. Report only the failing step.
run().catch(() => { console.error('FAIL: ' + stage); process.exitCode = 1; });
