/* eslint-disable @typescript-eslint/no-require-imports */
// Build with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54339 and
// NEXT_PUBLIC_SUPABASE_ANON_KEY=test-public-key. Uses only in-memory HTTP fixtures.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const nativeFetch = globalThis.fetch;
require('./register.cjs'); globalThis.fetch = nativeFetch;
const { loadChromium, launchOptions, edgeExecutable } = require('./browser-runtime.cjs');
const chromium = loadChromium(path.resolve('build/r1b-rank-compatibility/tools/node_modules/playwright'));
const fixture = require('./environment-dashboard-v4-fixture.cjs');
const { periodFixture } = require('./period-report-fixture.cjs');
const { aggregates } = require('./obs-matchups-fixture.cjs');
const origin = 'http://localhost:3299', out = path.resolve(process.env.ADMIN_TOOLS_EVIDENCE_DIR || 'build/admin-tools-evidence');
fs.mkdirSync(out, { recursive: true });
const screenshots = path.join(out, 'screenshots'); fs.mkdirSync(screenshots, { recursive: true });
const report = { checks: [], events: [], unexpected: [], rpc: [], mutations: [], browsers: [] };
const environments = [...structuredClone(fixture.environments), { ...fixture.environments[0], id: fixture.id(2), name: '以前の環境', created_at: '2026-09-01T00:00:00Z' }].map(row => ({ dashboard_end_at: null, ...row }));
const decks = structuredClone(fixture.decks);
const user = { id: fixture.id(90), aud: 'authenticated', role: 'authenticated', is_anonymous: false, email: 'fixture@example.test', app_metadata: {}, user_metadata: {} };
const suggestions = [{ id: fixture.id(91), user_id: user.id, class_name: 'エルフ', suggested_name: '候補デッキ', status: 'pending', memo: null }];
const sets=[];
const { analysisFixture } = require('./analysis-browser-fixture.cjs');
const tier = { id: fixture.id(201), revision: 1, document: require('../src/lib/creator/model').newTierDocument() };
const correlation = { id: fixture.id(202), tier_work_id: tier.id, revision: 1, document: require('../src/lib/creator/correlation').newCorrelationDocument() };
const adminRoutes = [
  '/admin', '/admin?section=tools', '/admin?section=environments', '/admin?section=decks',
  '/admin?section=decks&deckSection=create', '/admin?section=decks&deckSection=suggestions', '/admin/environment-review',
  '/admin/environment-review?view=report', '/admin/weekly-report', '/admin/creator/tier',
  '/admin/creator/images', '/admin/creator/correlation', '/admin/creator/correlation/new',
  '/admin/creator/correlation/' + correlation.id, '/admin/creator/tier/' + tier.id + '/correlation',
  '/admin/creator/obs-sets'
];
let admin = true;
let dashboardMode;
const api = http.createServer(async (req, res) => {
  try {
    res.setHeader('Content-Type', 'application/json');
    const url = new URL(req.url, 'http://127.0.0.1:54339'), table = url.pathname.split('/').at(-1);
    let body = ''; for await (const part of req) body += part;
    const args = body ? JSON.parse(body) : null;
    let data;
    if (url.pathname.includes('/rpc/')) {
      report.rpc.push({ name: table, args });
      if (table === 'get_environment_dashboard_aggregates_v4') data = fixture.dashboard(args, dashboardMode);
      else if (table === 'get_analysis_aggregates_v3_exclusive') data = aggregates();
      else if (table === 'get_analysis_aggregates_v3') data = analysisFixture([], args);
      else if (table === 'get_member_matchup_aggregates_v1') data = { version: 1, totalMatches: 0, groups: [] };
      else if (/get_period_report_aggregates_v[123]/.test(table)) data = periodFixture([], args);
      else if (table === 'get_home_dashboard') data = { summary: { total: 0, wins: 0, winRate: null, firstWinRate: null, secondWinRate: null }, recent: [] };
      else if (table === 'get_environment_reports' || table === 'get_editorial_articles') {
        assert.deepEqual(args, { p_slug: null });
        data = [];
      }
      else if (table === 'decide_deck_suggestion') {
        assert.ok(admin); assert.equal(args.p_operation, 'approve');
        const suggestion = suggestions.find(s => s.id === args.p_id); assert.ok(suggestion);
        const id = fixture.id(150); suggestion.status = 'approved';
        decks.push({ id, name: args.p_name, class_name: args.p_class, aliases: [], is_active: true, sort_order: 0 });
        report.mutations.push({ method: 'RPC', table, args }); data = { status: 'approved', archetype_id: id };
      }
      else throw Error('Unexpected RPC: ' + table);
    } else if (url.pathname === '/auth/v1/logout' && req.method === 'POST') {
      res.writeHead(204); res.end(); return;
    } else if (!['GET', 'HEAD'].includes(req.method)) {
      assert.ok(admin);
      const rows = { environments, deck_archetypes: decks, deck_suggestions: suggestions, creator_obs_sets: sets }[table];
      assert.ok(rows, 'Unexpected mutation: ' + table);
      report.mutations.push({ method: req.method, table, args });
      if (req.method === 'POST') rows.push({ id: fixture.id(100 + report.mutations.length), created_at: new Date().toISOString(), aliases: [], revision:1, updated_at:new Date().toISOString(), ...args });
      else if (req.method === 'PATCH') {
        const row = rows.find(r => r.id === url.searchParams.get('id')?.slice(3)); assert.ok(row);
        for (const [key, value] of url.searchParams) {
          if (value.startsWith('eq.')) assert.equal(String(row[key]), value.slice(3), 'fixture compare-and-set ' + key);
          if (value === 'is.null') assert.equal(row[key] ?? null, null);
        }
        Object.assign(row, args); if(table==='creator_obs_sets'){row.revision++;row.updated_at=new Date().toISOString();}
      }
      else throw Error('Unexpected method: ' + req.method);
      data = req.method === 'PATCH' && url.searchParams.get('select') === 'id' ? [{ id: url.searchParams.get('id').slice(3) }] : null;
      if(table==='creator_obs_sets')data=req.method==='POST'?rows.at(-1):rows.find(r=>r.id===url.searchParams.get('id')?.slice(3));
    } else if (url.pathname === '/auth/v1/user') data = user;
    else if (table === 'admin_users') data = admin ? { id: fixture.id(92), user_id: user.id } : null;
    else if (table === 'environments') data = environments;
    else if (table === 'deck_archetypes' || table === 'decks') data = decks.filter(d => !url.searchParams.has('id') || !url.searchParams.get('id').startsWith('gt.') || d.id > url.searchParams.get('id').slice(3));
    else if (table === 'deck_suggestions') data = suggestions;
    else if(table==='creator_obs_sets')data=url.searchParams.has('id')?sets.find(r=>r.id===url.searchParams.get('id').slice(3)):sets;
    else if (table === 'creator_tier_works' && url.searchParams.get('id') === 'eq.' + tier.id) data = tier;
    else if (table === 'creator_correlations' && (url.searchParams.get('id') === 'eq.' + correlation.id || url.searchParams.get('tier_work_id') === 'eq.' + tier.id)) data = correlation;
    else if (['environment_review_member_releases', 'environment_review_publications'].includes(table)) data = null;
    else if (['environment_review_runs', 'environment_review_events', 'my_decks', 'matches', 'creator_images', 'creator_tier_works', 'creator_correlations', 'creator_obs_sets'].includes(table)) data = [];
    else throw Error('Unexpected read: ' + url.pathname);
    if (Array.isArray(data) && ['environments', 'deck_archetypes', 'decks'].includes(table)) {
      const id = url.searchParams.get('id');
      if (id?.startsWith('eq.')) data = data.filter(row => row.id === id.slice(3));
      if (req.headers.accept?.includes('application/vnd.pgrst.object+json')) data = data[0] ?? null;
    }
    res.end(JSON.stringify(data));
  } catch (error) { report.unexpected.push(error.message); res.writeHead(500); res.end('{}'); }
});

async function main() {
  await new Promise(resolve => api.listen(54339, '127.0.0.1', resolve));
  const log = fs.openSync(path.join(out, 'server.log'), 'w');
  const app = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '-p', '3299'], {
    windowsHide: true, stdio: ['ignore', log, log],
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54339', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-public-key', ADMIN_SUGGESTION_WRITES: 'rpc', OPENAI_API_KEY: '' },
  });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) { try { if ((await fetch(origin + '/privacy')).ok) { ready = true; break; } } catch {} await new Promise(resolve => setTimeout(resolve, 300)); }
    assert.ok(ready, 'local server ready');
    const browsers = ['chromium'];
    if (edgeExecutable()) browsers.push('edge');
    for (const name of browsers) {
      browser = await chromium.launch(launchOptions({ edge: name === 'edge' }));
      report.browsers.push({ name, version: browser.version() });
      const context = await browser.newContext({ viewport: { width: 1440, height: 1080 }, timezoneId: 'Asia/Tokyo' });
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        // Vercel serves this deployment asset; the local Next server has no analytics service.
        if (url.origin === origin && url.pathname === '/_vercel/insights/script.js' && route.request().method() === 'GET') {
          return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* Local analytics fixture */' });
        }
        if (['localhost', '127.0.0.1'].includes(url.hostname) || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
        report.unexpected.push('External browser request: ' + url.origin); return route.abort();
      });
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const session = { access_token: ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: user.id, exp })).toString('base64url'), 'fixture'].join('.'), refresh_token: 'fixture', expires_at: exp, expires_in: 3600, token_type: 'bearer', user };
      await context.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'), url: origin }]);
      context.on('page', p => {
        p.on('pageerror', e => report.events.push({ browser: name, type: 'pageerror', message: e.message }));
        p.on('console', m => {
          if (['warning', 'error'].includes(m.type())) {
            const location = URL.parse(m.location().url);
            report.events.push({ browser: name, type: m.type(), message: m.text(), path: location?.pathname });
          }
        });
      });
      const page = await context.newPage();page.on('dialog',d=>d.accept());
      const go = async url => { const response = await page.goto(origin + url, { waitUntil: 'networkidle' }); assert.equal(response.status(), 200, url); };
      const section = title => page.locator('section').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
      const checkFits = async () => {
        const escaped = await page.locator('main').evaluate(el => [...el.querySelectorAll('section, input:not([type=hidden]), select, button, a, summary, h2')].filter(n => {
          const r = n.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1);
        }).map(n => n.tagName + ':' + n.textContent.slice(0, 40)));
        assert.deepEqual(escaped, [], 'all visible controls and cards fit viewport');
      };
      const nav = page.getByRole('navigation', { name: 'グローバルナビゲーション' });
      const themeSelect = page.getByRole('combobox', { name: '表示テーマ' });
      const adminNav = page.getByRole('navigation', { name: '管理機能', exact: true });
      const tools = page.getByRole('region', { name: '運用ツール', exact: true });
      const png = page.getByRole('button', { name: 'PNG保存（X用）', exact: true });
      const destinations = ['/', '/matches', '/decks', '/analysis', '/environment', '/environment/reports', '/admin'];
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const theme of ['light', 'dark']) {
          await go('/admin');
          await themeSelect.selectOption(theme);
          for (const url of adminRoutes) {
            await go(url);
            assert.equal(await themeSelect.count(), 1, url);
            assert.deepEqual(await nav.getByRole('link').evaluateAll(links => links.map(a => a.pathname + a.search)), destinations, url);
            assert.equal(await nav.getByRole('link', { name: 'レポート', exact: true }).getAttribute('href'), '/environment/reports', url);
            assert.equal(await nav.locator('[aria-current="page"]').innerText(), '管理');
            assert.equal(await page.getByRole('button', {name:'ログアウト', exact:true}).count(), 1);
            assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), url + ' overflows ' + width);
            if (url === '/admin' || url === '/admin?section=tools') {
              assert.equal(await adminNav.locator('[aria-current="page"]').innerText(), '管理ホーム');
              await tools.waitFor();
            }
            const hasPng = url === '/admin/creator/tier' || url.endsWith('/correlation') && url.includes('/tier/') || url.startsWith('/admin/creator/correlation/');
            assert.equal(await png.count(), hasPng ? 1 : 0, url);
            if (name === 'chromium' && ['/admin?section=tools', '/admin/creator/correlation/new'].includes(url)) {
              const screen = url.includes('tools') ? 'tools' : 'correlation';
              await page.screenshot({ path: path.join(screenshots, screen + '-' + width + '-' + theme + '.png') });
            }
          }
          report.checks.push(name + ' ' + width + 'px ' + theme + ': all admin pages, active navigation, single theme/logout, no horizontal overflow');
        }
      }
      for (const output of ['tier/' + tier.id, 'correlation/' + tier.id, 'set/' + tier.id, 'correlation-work/' + correlation.id]) {
        await go('/admin/obs/' + output + '?transparent=1');
        assert.ok(await page.locator('[data-tier-artwork], [data-correlation-artwork]').count(), output);
        assert.equal(await nav.count(), 0, output);
        assert.equal(await themeSelect.count(), 0, output);
        assert.equal(await page.locator('html').getAttribute('data-theme'), 'light', output);
      }
      await go('/admin/creator/correlation/new');
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
      const zoom = page.getByRole('group', { name: 'キャンバスの表示倍率' });
      const preview = page.locator('[data-correlation-preview]');
      await zoom.getByRole('button', { name: '2倍', exact: true }).click();
      assert.ok(await preview.evaluate(el => el.scrollWidth > el.clientWidth));
      await zoom.getByRole('button', { name: '原寸で確認', exact: true }).click();
      assert.equal((await preview.locator('[data-correlation-canvas]').boundingBox()).width, 1920);
      await zoom.getByRole('button', { name: '幅に合わせる', exact: true }).click();
      assert.ok(await preview.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await page.getByRole('textbox', {name:'相関図タイトル', exact:true}).fill('未保存の相関図');
      page.removeAllListeners('dialog');
      const cancelled = page.waitForEvent('dialog').then(dialog => dialog.dismiss());
      await nav.getByRole('link', {name:'ホーム', exact:true}).click();
      await cancelled;
      assert.equal(new URL(page.url()).pathname, '/admin/creator/correlation/new');
      page.on('dialog', dialog => dialog.accept());
      for (const href of [...destinations.slice(0, -1), '/guide']) {
        await page.locator('header').locator('a[href="' + href + '"]').last().click();
        const destination = new URL(href, origin);
        await page.waitForURL(url => url.pathname === destination.pathname && (!destination.search || url.search === destination.search));
        if (href === '/environment/reports') {
          await page.getByRole('heading', { name: '環境レポート', level: 1 }).waitFor();
          assert.equal(await nav.locator('[aria-current="page"]').innerText(), 'レポート');
          assert.equal(await page.getByRole('tablist').count(), 0);
        }
        assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
        if (href === '/guide') await go('/admin');
        else {
          await nav.getByRole('link', {name:'管理', exact:true}).click();
          await page.waitForURL(origin + '/admin');
        }
      }
      await themeSelect.selectOption('light');
      report.checks.push(name + ': normal destinations, return navigation, theme persistence and unsaved edit cancellation');
      for (const width of [1920, 1440, 1152, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 1080 });
        await go('/admin?section=tools');
        assert.deepEqual(await adminNav.getByRole('link').allTextContents(), ['管理ホーム', '環境管理', '標準デッキ管理']);
        const overview = page.getByRole('region', { name: '登録状況' });
        assert.deepEqual(await overview.getByRole('link').evaluateAll(links => links.map(a => a.getAttribute('href'))),
          ['/admin?section=environments', '/admin?section=decks', '/admin?section=decks&deckSection=suggestions']);
        assert.equal(await overview.getByText('未処理 1件', { exact: true }).count(), 1);
        const groups = tools.locator(':scope > section');
        assert.deepEqual(await groups.getByRole('heading', { level: 2 }).allTextContents(), ['総合環境評価', '環境レポート', '制作・配信']);
        assert.equal(await tools.getByRole('link').count(), 8);
        assert.equal(await page.getByText('期間レポート', { exact: true }).count(), 0);
        assert.equal(await page.locator('a[href^="/admin/weekly-report"]').count(), 0);
        assert.equal(await page.getByText('環境データOBS表示', { exact: true }).count(), 0);
        assert.equal(await page.getByText('OBSの設定・使い方', { exact: true }).count(), 0);
        assert.equal(await page.getByText('Tier表・相関図制作', { exact: true }).count(), 0);
        assert.equal(await page.getByRole('link', { name: '制作画面を開く', exact: true }).count(), 0);
        for (const [group, title, href] of [
          ['総合環境評価', '評価を作成・編集', '/admin/environment-review'],
          ['総合環境評価', '確定版の確認・会員公開', '/admin/environment-review?view=report'],
          ['環境レポート', '自由記事を作成・編集', '/admin/editorial'],
          ['環境レポート', '週次レポートの管理', '/admin/environment-review?view=reports'],
          ['制作・配信', 'Tier表メーカー', '/admin/creator/tier'],
          ['制作・配信', '相関図メーカー', '/admin/creator/correlation'],
          ['制作・配信', '共通画像ライブラリ', '/admin/creator/images'],
          ['制作・配信', 'OBS表示管理', '/admin/creator/obs-sets']
        ]) {
          const groupPanel = groups.filter({ has: page.getByRole('heading', { name: group, exact: true }) });
          const link = groupPanel.getByRole('link', { name: title, exact: true });
          assert.equal(await link.getAttribute('href'), href);
          assert.ok((await link.boundingBox()).height >= 44);
          await link.focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab'); assert.ok(await link.evaluate(e => e === document.activeElement));
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await checkFits();
        const rects = nodes => nodes.map(n => {
          const { x, y, right, bottom } = n.getBoundingClientRect();
          return { x, y, right, bottom };
        });
        const [evaluation, reports, creator] = await groups.evaluateAll(rects);
        if (width >= 768) {
          assert.equal(evaluation.y, reports.y);
          assert.equal(evaluation.bottom, reports.bottom);
          assert.ok(evaluation.right < reports.x);
        } else {
          assert.ok(evaluation.bottom < reports.y);
        }
        assert.ok(reports.bottom < creator.y);
        assert.equal(creator.x, evaluation.x);
        assert.equal(creator.right, reports.right);
        const buttons = await groups.last().getByRole('link').evaluateAll(rects);
        const columns = width >= 1024 ? 4 : width >= 640 ? 2 : 1;
        for (let i = 1; i < buttons.length; i++) {
          if (i % columns) {
            assert.equal(buttons[i].y, buttons[i - 1].y);
            assert.ok(buttons[i - 1].right < buttons[i].x);
          } else {
            assert.equal(buttons[i].x, buttons[0].x);
            assert.ok(buttons[i - 1].bottom < buttons[i].y);
          }
        }
        const obsPanel = await section('環境データ').boundingBox();
        assert.ok(creator.bottom < obsPanel.y);
        assert.equal(creator.x, obsPanel.x);
        assert.equal(creator.right, obsPanel.x + obsPanel.width);
        await page.screenshot({ path: path.join(screenshots, name+'-cards-'+width+'.png'), fullPage:true });
        const direct = section('環境データ');
        const directLink = direct.getByRole('link', { name: 'OBSビューを開く（別タブ）', exact: true });
        assert.ok((await directLink.boundingBox()).height >= 44);
        assert.equal(await directLink.getAttribute('target'), '_blank');
        assert.equal(await directLink.getAttribute('rel'), 'noopener noreferrer');
        assert.equal(await direct.locator('details, summary').count(), 0, 'removed admin help leaves no disclosure control');
        await directLink.focus(); assert.ok(await directLink.evaluate(e => e === document.activeElement));
        await direct.getByRole('button', { name: /ランク・レート帯/ }).click();
        const directDialog = page.getByRole('dialog'); await directDialog.waitFor();
        assert.ok(await directDialog.evaluate(n => { const r = n.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }));
        await page.screenshot({ path: path.join(screenshots, `${name}-direct-ranks-${width}.png`), fullPage: true });
        await page.getByRole('button', { name: 'キャンセル', exact: true }).click();
        await page.getByRole('link',{name:'OBS表示管理',exact:true}).click();
        await page.getByRole('checkbox',{name:'環境データ',exact:true}).check();
        const details = page.locator('details');
        assert.equal(await details.getAttribute('open'), null);
        await page.screenshot({ path: path.join(screenshots, `${name}-tools-${width}.png`), fullPage: true });
        const summary = page.locator('summary'); await summary.focus(); await page.keyboard.press('Enter');
        assert.notEqual(await details.getAttribute('open'), null);
        for (const text of ['1920 × 高さ1080', '管理者ログインが必要', '再読み込み', 'スクロール']) assert.ok((await details.innerText()).includes(text));
        await checkFits();
        await page.screenshot({ path: path.join(screenshots, `${name}-help-${width}.png`), fullPage: true });
        await summary.click(); assert.equal(await details.getAttribute('open'), null);
        await page.getByRole('button', { name: /ランク・レート帯/ }).click();
        const dialog = page.getByRole('dialog'); await dialog.waitFor();
        assert.ok(await dialog.evaluate(n => { const r = n.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }));
        await page.screenshot({ path: path.join(screenshots, `${name}-ranks-${width}.png`), fullPage: true });
        await page.getByRole('button', { name: 'キャンセル', exact: true }).click();
        await page.getByRole('link', { name: '管理ホームへ戻る', exact: true }).click();
        await adminNav.getByRole('link', { name: '環境管理', exact: true }).click();
        await page.getByRole('heading', { name: /^環境一覧/ }).waitFor();
        await page.getByText('環境を追加する', { exact: true }).click();
        await page.getByRole('button', { name: '環境を追加', exact: true }).waitFor();
        await checkFits();
        await adminNav.getByRole('link', { name: '標準デッキ管理', exact: true }).click();
        await page.getByRole('heading', { name: /^標準デッキ一覧/ }).waitFor();
        await checkFits();
        const search = page.getByRole('search', { name: '標準デッキ' });
        await search.getByRole('searchbox', { name: 'デッキ名で検索' }).fill('該当しないテスト用名称');
        await search.getByRole('button', { name: '絞り込み', exact: true }).click();
        await page.getByRole('heading', { name: /^標準デッキ一覧 0 \/ / }).waitFor();
        await checkFits();
        await page.getByRole('link', { name: '絞り込みを解除' }).click();
        await page.getByRole('heading', { name: /^標準デッキ一覧 [1-9]/ }).waitFor();
        for (const [tab, title] of [['新規追加', '標準デッキの追加'], ['候補承認', '新規デッキ候補']]) {
          await page.getByRole('link', { name: tab, exact: true }).click();
          await page.getByRole('heading', { name: title, exact: true }).waitFor();
          if (tab === '候補承認') await page.getByRole('button', { name: '採用', exact: true }).waitFor();
          await checkFits();
        }
        await adminNav.getByRole('link', { name: '管理ホーム', exact: true }).click();
        await tools.getByRole('link', { name: 'Tier表メーカー', exact: true }).waitFor();
        report.checks.push(`${name} ${width}px: cards, filters, rank dialog, keyboard disclosure, tabs and deck sub-tabs`);
      }
      await page.setViewportSize({ width: 1440, height: 1080 });
      const visits = []; page.on('framenavigated', frame => { if (frame === page.mainFrame()) visits.push(new URL(frame.url()).pathname); });
      await page.getByRole('link', { name: 'Tier表メーカー', exact: true }).click();
      await page.waitForURL(origin + '/admin/creator/tier');
      await page.getByRole('heading', { name: 'Tier表メーカー', exact: true, level: 1 }).waitFor();
      assert.equal(new URL(page.url()).pathname, '/admin/creator/tier'); assert.ok(!visits.includes('/admin/creator'));
      await page.getByRole('link', { name: '管理ホームへ戻る', exact: true }).click(); await page.waitForURL(origin + '/admin?section=tools');
      for (const [title, url] of [['相関図メーカー', '/admin/creator/correlation'], ['共通画像ライブラリ', '/admin/creator/images'], ['OBS表示管理', '/admin/creator/obs-sets']]) {
        const count = report.mutations.length;
        await page.getByRole('link', { name: title, exact: true }).click();
        await page.waitForURL(origin + url);
        await page.getByRole('heading', { name: title, exact: true, level: 1 }).waitFor(); assert.equal(new URL(page.url()).pathname, url);
        assert.equal(report.mutations.length, count, 'tool entry does not save a work');
        await page.getByRole('link', { name: '管理ホームへ戻る', exact: true }).click(); await page.waitForURL(origin + '/admin?section=tools');
      }
      await go('/admin/creator'); assert.equal(page.url(), origin + '/admin?section=tools');
      await page.getByRole('heading', { name: '管理画面', exact: true }).waitFor();
      await page.getByRole('link', { name: 'Tier表メーカー', exact: true }).click(); await page.getByRole('heading', { name: 'Tier表メーカー', exact: true, level: 1 }).waitFor();
      await go('/admin/creator/tier'); await page.getByRole('heading', { name: 'Tier表メーカー', exact: true }).waitFor();
      await page.getByRole('link', { name: '管理ホームへ戻る', exact: true }).click();
      assert.equal(await page.getByRole('link', { name: 'レポートを開く', exact: true }).count(), 0);
      await go('/admin/weekly-report'); await page.getByRole('heading', { name: '期間環境レポート', exact: true }).waitFor();
      assert.equal(new URL(page.url()).pathname, '/admin/weekly-report');
      await go('/admin/weekly-report?start=2026-10-01&end=2026-10-07&rank=master'); await page.getByRole('heading', { name: '期間環境レポート', exact: true }).waitFor();
      report.checks.push(`${name}: all four creator entries/returns, existing Creator URLs, report entry hidden while direct/bookmarked report URLs still work`);
      await go('/admin?section=tools');
      const directSettings = section('環境データ'), directMutationCount = report.mutations.length, directSets = structuredClone(sets);
      await directSettings.getByRole('combobox', { name: /^環境/ }).selectOption(fixture.id(2));
      await directSettings.getByRole('button', { name: /ランク・レート帯/ }).click();
      await page.getByRole('button', { name: 'Master', exact: true }).click();
      await page.getByRole('checkbox', { name: 'GrandMaster / EPIC', exact: true }).check();
      await page.getByRole('button', { name: '適用', exact: true }).click();
      const directLink = directSettings.getByRole('link', { name: 'OBSビューを開く（別タブ）', exact: true });
      for (const period of ['24h', '3d', '7d', '30d', 'all']) {
        await directSettings.getByRole('combobox', { name: /^期間/ }).selectOption(period);
        const url = new URL(await directLink.getAttribute('href'), origin);
        assert.equal(url.pathname, '/admin/obs/environment'); assert.equal(url.searchParams.get('environment'), fixture.id(2));
        assert.equal(url.searchParams.get('period'), period);
        const ranks = url.searchParams.get('ranks').split(',');
        assert.ok(ranks.some(r => r.startsWith('master:')) && ranks.includes('grandmaster:epic'));
        const pending = context.waitForEvent('page'); await directLink.click(); const obs = await pending;
        await obs.setViewportSize({ width: 1152, height: 1080 });
        await obs.waitForLoadState('networkidle'); assert.equal(obs.url(), url.href);
        assert.equal(await obs.getByRole('navigation', { name: 'グローバルナビゲーション' }).count(), 0);
        assert.equal(await obs.getByLabel('表示テーマ').count(), 0);
        const text = await obs.locator('main').innerText(); assert.match(text, /以前の環境/);
        assert.match(text, /Master/); assert.match(text, /GrandMaster \/ EPIC/);
        assert.match(text, period === 'all' ? /環境全期間/ : new RegExp({ '24h': '直近24時間', '3d': '直近3日', '7d': '直近7日', '30d': '直近30日' }[period]));
        const rpc = report.rpc.filter(r => r.name === 'get_environment_dashboard_aggregates_v4').at(-1);
        assert.equal(rpc.args.p_environment_id, fixture.id(2)); assert.equal(rpc.args.p_period, period); assert.deepEqual(rpc.args.p_rank_filters, ranks);
        assert.equal(Math.round((await obs.locator('main').boundingBox()).width), 1152, 'standalone reference width remains 1152');
        await obs.screenshot({ path: path.join(screenshots, `${name}-direct-obs-${period}.png`), fullPage: true });
        await obs.reload({ waitUntil: 'networkidle' }); assert.equal(obs.url(), url.href); await obs.close();
      }
      await page.screenshot({ path: path.join(screenshots, `${name}-direct-conditions.png`), fullPage: true });
      await directSettings.getByRole('combobox', { name: /^環境/ }).selectOption(fixture.environments[0].id);
      assert.equal(new URL(await directLink.getAttribute('href'), origin).searchParams.get('environment'), fixture.environments[0].id);
      dashboardMode = 'empty';
      const emptyPending = context.waitForEvent('page'); await directLink.click(); const emptyObs = await emptyPending;
      await emptyObs.waitForLoadState('networkidle'); assert.match(await emptyObs.locator('main').innerText(), /データなし/);
      await emptyObs.screenshot({ path: path.join(screenshots, `${name}-direct-obs-empty.png`), fullPage: true }); await emptyObs.close(); dashboardMode = undefined;
      assert.equal(report.mutations.length, directMutationCount, 'direct OBS performs zero writes');
      assert.deepEqual(sets, directSets, 'direct OBS never creates or changes a saved set');
      report.checks.push(`${name}: direct environment OBS: environment/all five periods/multiple ranks -> unchanged standalone URL -> exact RPC conditions; new tab, reload, 1152px, empty state, zero writes or saved sets`);
      await page.getByRole('link',{name:'OBS表示管理',exact:true}).click();
      await page.getByRole('checkbox',{name:'Tier表',exact:true}).uncheck();await page.getByRole('checkbox',{name:'相関図',exact:true}).uncheck();await page.getByRole('checkbox',{name:'環境データ',exact:true}).check();
      const settings = page.getByRole('region',{name:'セット編集',exact:true});
      const save=async()=>{await page.getByRole('button',{name:'セットを保存',exact:true}).click();await page.getByRole('status').filter({hasText:'OBSセットを保存しました'}).waitFor();};
      await settings.getByRole('combobox', { name: /^環境/ }).selectOption(fixture.id(2));
      for (const period of ['24h', '3d', '7d', '30d', 'all']) {
        await settings.getByRole('combobox', { name: /^期間/ }).selectOption(period);
        await save();const saved=sets.find(s=>s.id===new URL(page.url()).searchParams.get('set'));assert.equal(saved.environment_id,fixture.id(2));assert.equal(saved.environment_period,period);
      }
      await settings.getByRole('button', { name: /ランク・レート帯/ }).click();
      await page.getByRole('button', { name: 'Master', exact: true }).click();
      await page.getByRole('checkbox', { name: 'GrandMaster / EPIC', exact: true }).check();
      await page.getByRole('button', { name: '適用', exact: true }).click();
      await save();
      const link = settings.getByRole('link',{name:'OBS表示を開く',exact:true}), href = new URL(await link.getAttribute('href'), origin);
      assert.equal(await link.getAttribute('target'), '_blank');
      const saved=sets.find(s=>s.id===new URL(page.url()).searchParams.get('set'));assert.ok(saved.environment_ranks.some(r=>r.startsWith('master:'))&&saved.environment_ranks.includes('grandmaster:epic'));
      const popupReady = context.waitForEvent('page'); await link.click(); const popup = await popupReady;
      await popup.waitForLoadState('networkidle'); assert.equal(popup.url(), href.href);
      assert.equal(await popup.getByRole('navigation', {name:'グローバルナビゲーション'}).count(), 0);
      assert.equal(await popup.getByLabel('表示テーマ').count(), 0);
      assert.match(await popup.locator('main').innerText(), /環境全期間/);
      const rpc = report.rpc.filter(r => r.name === 'get_environment_dashboard_aggregates_v4').at(-1);
      assert.equal(rpc.args.p_environment_id, fixture.id(2)); assert.equal(rpc.args.p_period, 'all');
      assert.deepEqual(rpc.args.p_rank_filters, saved.environment_ranks);
      await popup.reload({ waitUntil: 'networkidle' }); assert.equal(popup.url(), href.href); await popup.close();
      await settings.getByRole('combobox', { name: /^期間/ }).selectOption('3d');
      await save();
      const fixedReady = context.waitForEvent('page'); await link.click(); const fixed = await fixedReady;
      await fixed.waitForLoadState('networkidle'); assert.match(await fixed.locator('main').innerText(), /直近3日/); await fixed.close();
      await page.getByRole('link',{name:'管理ホームへ戻る',exact:true}).click();
      await page.getByRole('navigation', { name: 'グローバルナビゲーション' }).getByRole('link', { name: 'ホーム', exact: true }).click(); await page.waitForURL(origin + '/');
      report.checks.push(`${name}: all periods, environment, multiple ranks, all-time/fixed OBS new tabs, query persistence/RPC args, normal screen`);
      if (name === browsers.at(-1)) {
        const editName = async (id, value) => {
          const toggle = page.locator('#batch-toggle-' + id);
          if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
          assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
          const field = page.locator('input[name="name_' + id + '"]');
          await field.fill(value);
          await toggle.getByText('未保存', { exact: true }).waitFor();
          await toggle.click();
          assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
          assert.equal(await field.inputValue(), value, 'collapsing preserves unsaved edits');
        };
        await go('/admin?section=environments');
        await page.getByText('環境を追加する', { exact: true }).click();
        const create = page.locator('form').filter({ has: page.locator('input[name=operation][value=create]') });
        await create.locator('input[name=name]').fill('追加確認環境'); await create.locator('input[name=start_date]').fill('2026-10-03');
        await create.locator('input[name=match_input_start_at]').fill('2026-10-03T12:00');
        await create.locator('input[name=match_input_end_at]').fill('2026-10-04T12:00');
        await create.getByRole('button', { name: '環境を追加', exact: true }).click();
        await page.getByText('環境を追加しました。', { exact: true }).waitFor();
        const added = environments.find(e => e.name === '追加確認環境'); assert.equal(added.match_input_start_at, '2026-10-03T03:00:00.000Z');
        await editName(added.id, '更新確認環境');
        await page.getByRole('button', { name: '環境を一括更新', exact: true }).first().click();
        await page.getByRole('status').filter({ hasText: `環境${environments.length}件を更新しました。` }).waitFor(); assert.equal(added.name, '更新確認環境');
        assert.match(await page.locator(`#batch-toggle-${added.id}`).innerText(), /保存済み/);
        await page.getByRole('link', { name: '標準デッキ管理', exact: true }).click(); await page.getByRole('link', { name: '新規追加', exact: true }).click();
        await page.getByRole('heading', { name: '標準デッキの追加', exact: true }).waitFor();
        await page.getByLabel('標準デッキ名', { exact: true }).fill('追加確認デッキ');
        await page.getByRole('button', { name: '標準デッキを追加', exact: true }).click();
        await page.getByText('標準デッキを追加しました。', { exact: true }).waitFor(); assert.ok(decks.some(d => d.name === '追加確認デッキ'));
        await page.getByRole('link', { name: '一覧・更新', exact: true }).click();
        await page.getByRole('heading', { name: /^標準デッキ一覧/ }).waitFor();
        await editName(fixture.decks[0].id, '更新確認デッキ');
        await page.getByRole('button', { name: '一括更新', exact: true }).first().click();
        await page.getByRole('status').filter({ hasText: `標準デッキ${decks.length}件を更新しました。` }).waitFor(); assert.equal(decks[0].name, '更新確認デッキ');
        assert.match(await page.locator(`#batch-toggle-${fixture.decks[0].id}`).innerText(), /保存済み/);
        await page.getByRole('link', { name: '候補承認', exact: true }).click();
        const approve = page.getByRole('button', { name: '採用', exact: true });
        const beforeApproval = report.mutations.length;
        page.removeAllListeners('dialog');
        const dismiss = page.waitForEvent('dialog').then(dialog => dialog.dismiss());
        await approve.click();
        await dismiss;
        assert.equal(report.mutations.length, beforeApproval);
        assert.equal(suggestions[0].status, 'pending');
        page.on('dialog', dialog => dialog.accept());
        await approve.click();
        const approval = page.getByRole('status').filter({ hasText: '候補を標準デッキとして採用しました。' });
        await approval.waitFor(); assert.equal(suggestions[0].status, 'approved');
        await page.getByText('未処理 0件', { exact: true }).waitFor();
        await page.getByText('採用済み', { exact: true }).waitFor();
        assert.equal((await approval.innerText()).replace(/\s+/g, ' ').trim(), '候補を標準デッキとして採用しました。 標準デッキID: ' + fixture.id(150));
        assert.ok(decks.some(d => d.id === fixture.id(150) && d.name === suggestions[0].suggested_name));
        report.checks.push(`${name}: environment create/update; deck create/update/approval through unchanged actions (in-memory writes only)`);
      }
      admin = false;
      const protectedRoutes = [...adminRoutes, '/admin/editorial', '/admin/environment-review?view=reports', '/admin/creator', '/admin/obs/environment'];
      for (const role of ['member', 'guest']) {
        user.is_anonymous = role === 'guest';
        for (const route of protectedRoutes) {
          const response = await context.request.get(origin + route, { maxRedirects: 0 });
          assert.equal(response.status(), 307, role + ' denied ' + route);
        }
      }
      const anonymous = await browser.newContext();
      for (const route of protectedRoutes) assert.equal((await anonymous.request.get(origin + route, { maxRedirects: 0 })).status(), 307, 'anonymous denied ' + route);
      await anonymous.close(); admin = true; user.is_anonymous = false;
      report.checks.push(`${name}: member, Guest and anonymous denied all administrative pages and the direct OBS environment route`);
      await go('/admin/creator/tier');
      await page.getByRole('button', {name:'ログアウト', exact:true}).click();
      await page.waitForURL(origin + '/login');
      assert.ok(!(await context.cookies()).some(cookie => cookie.name.startsWith('sb-127-auth-token')));
      assert.equal((await context.request.get(origin + '/admin', {maxRedirects:0})).status(), 307);
      report.checks.push(name + ': logout clears session and subsequent admin request is denied');
      await context.close(); await browser.close(); browser = null;
    }
    assert.deepEqual(report.unexpected, []); assert.deepEqual(report.events, []);
    report.status = 'passed'; console.log(JSON.stringify({ status: report.status, browsers: report.browsers, checks: report.checks, events: report.events }, null, 2));
  } finally {
    fs.writeFileSync(path.join(out, 'browser-result.json'), JSON.stringify(report, null, 2));
    if (browser) await browser.close(); app.kill(); api.closeAllConnections(); api.close(); fs.closeSync(log);
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
