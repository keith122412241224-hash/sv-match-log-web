/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const users = require('../src/lib/data');
const archive = require('../src/lib/public-reports');
const { GET } = require('../src/app/api/environment/reports/route');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { EnvironmentFilters } = require('../src/components/environment/EnvironmentFilters');
const { ReportList } = require('../src/components/environment/ReportList');

test('member list checks the session before reading the shared publication list and never caches failures', async t => {
  let user = null;
  t.mock.method(users, 'getCurrentUser', async () => user);
  const rows = [{slug:'example', title:'合成記事', summary:'概要', environment:'環境', publishedAt:'2026-12-01', updatedAt:'2026-12-01'}];
  const list = t.mock.method(archive, 'listReports', async () => rows);
  for (user of [null, {is_anonymous:true}]) assert.equal((await GET()).status, 401);
  assert.equal(list.mock.callCount(), 0);
  user = {is_anonymous:false};
  const response = await GET();
  assert.deepEqual(await response.json(), rows);
  assert.equal(list.mock.callCount(), 1);
  list.mock.mockImplementation(async () => { throw new Error('internal detail'); });
  const failed = await GET();
  assert.equal(failed.status, 503);
  assert.match(failed.headers.get('cache-control'), /no-store/);
  assert.doesNotMatch(await failed.text(), /internal detail/);
});

test('environment contains only the summary, trends and Tier tabs, with dashboard controls intact', () => {
  const props = {canViewReview:true, environments:[], activeDeckIds:[], initialData:null,
    initialFailed:false, initialSelection:{environment:'', period:'7d', ranks:['aa']}};
  for (const initialTab of ['summary', 'review']) {
    const html = renderToStaticMarkup(React.createElement(EnvironmentFilters, {...props, initialTab}));
    assert.deepEqual([...html.matchAll(/role="tab" id="environment-tab-(\w+)"/g)].map(m => m[1]), ['summary','trends','review']);
    assert.match(html, new RegExp('id="environment-tab-' + initialTab + '"[^>]+aria-selected="true"'));
    assert.match(html, /環境データの条件/);
    assert.match(html, /自分の登録データを見る/);
    assert.doesNotMatch(html, /環境レポート|environment-panel-reports/);
  }
});

test('the member archive is independent of the dashboard and falls back to public articles for non-members', async t => {
  const { default: page } = require('../src/app/environment/reports/page');
  const { default: environment } = require('../src/app/environment/page');
  const { AppShell } = require('../src/components/AppShell');
  const server = require('../src/lib/supabase/server');
  const client = t.mock.method(server, 'createSupabaseServerClient', () => { throw Error('unexpected dashboard access'); });
  let user;
  t.mock.method(users, 'getCurrentUser', async () => user);
  const legacy = {searchParams:Promise.resolve({tab:'reports',environment:'env',period:'7d',ranks:'aa,a',other:'ignored'})};
  const redirectsTo = destination => error => error.digest === 'NEXT_REDIRECT;replace;' + destination + ';307;';
  for (user of [null, {is_anonymous:true}, {}]) {
    await assert.rejects(page(legacy), redirectsTo('/reports'));
    await assert.rejects(environment(legacy), redirectsTo('/reports'));
  }
  user = {is_anonymous:false};
  await assert.rejects(environment(legacy), redirectsTo('/environment/reports?environment=env&period=7d&ranks=aa%2Ca'));
  await assert.rejects(environment({searchParams:Promise.resolve({tab:'reports',rank:'master'})}),
    redirectsTo('/environment/reports?rank=master'));
  const shell = await page({searchParams:Promise.resolve({})});
  assert.equal(shell.type, AppShell);
  assert.equal(shell.props.activeHref, '/environment/reports');
  const html = renderToStaticMarkup(shell.props.children);
  assert.match(html, /<h1[^>]*>環境レポート<\/h1>/);
  assert.match(html, /環境レポートを読み込み中/);
  assert.doesNotMatch(html, /環境データ|role="tab|自分の登録データを見る|<form/);
  const retained = renderToStaticMarkup((await page(legacy)).props.children);
  assert.ok(retained.includes('href="/environment?environment=env&amp;period=7d&amp;ranks=aa%2Ca"'));
  assert.doesNotMatch(retained, /ignored/);
  assert.equal(client.mock.callCount(), 0);
});

test('shared archive list keeps public article links clean and handles zero rows', () => {
  const r = {slug:'example', title:'第1号', summary:'概要文', environment:'合成環境', publishedAt:'2026-12-01T00:00:00Z'};
  const render = props => renderToStaticMarkup(React.createElement(ReportList, props));
  assert.match(render({reports:[]}), /公開中の環境レポートはありません/);
  const html = render({reports:[r]});
  for (const text of [r.title,r.summary,r.environment,'2026/12/01 9:00','href="/reports/example"']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /記事を読む|過去のレポート|tab=reports/);
});

test('member list highlights only the first publication and omits empty archives', () => {
  const latest = {slug:'example', title:'新しい記事', summary:'概要文', environment:'合成環境', publishedAt:'2026-12-02T00:00:00Z'};
  const older = {...latest, slug:'older', title:'前の記事', publishedAt:'2026-12-01T00:00:00Z'};
  const render = (reports, hours=1) => renderToStaticMarkup(React.createElement(ReportList, {
    reports, member:{articleQuery:'?tab=reports',loadedAt:Date.parse(latest.publishedAt)+hours*3600000}
  }));
  assert.match(render([]), /公開中の環境レポートはありません/);
  assert.doesNotMatch(render([latest]), /過去のレポート|<ol/);
  assert.doesNotMatch(render([latest],72), />NEW</);
  const both = render([latest, older]);
  assert.equal(both.match(/>NEW</g).length, 1);
  assert.equal(both.match(/記事を読む/g).length, 1);
  assert.match(both, /<h2[^>]*>新しい記事.*過去のレポート.*<h3[^>]*>前の記事/);
  assert.deepEqual([...both.matchAll(/href="([^"]+)"/g)].map(m => m[1]),
    ['/reports/example?tab=reports','/reports/older?tab=reports']);
});
