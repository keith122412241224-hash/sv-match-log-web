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

test('direct report tab selects the fourth tab and omits the dashboard controls', () => {
  const props = {canViewReview:true, environments:[], activeDeckIds:[], initialData:null,
    initialFailed:false, initialSelection:{environment:'', period:'7d', ranks:['aa']}};
  const render = initialTab => renderToStaticMarkup(React.createElement(EnvironmentFilters, {...props, initialTab}));
  const reports = render('reports');
  assert.deepEqual([...reports.matchAll(/role="tab" id="environment-tab-(\w+)"/g)].map(m => m[1]), ['summary','trends','review','reports']);
  assert.match(reports, /id="environment-tab-reports"[^>]+aria-selected="true"/);
  assert.doesNotMatch(reports, /環境データの条件|自分の登録データを見る/);
  assert.match(reports, /環境レポートを読み込み中/);
  const summary = render('summary');
  assert.match(summary, /環境データの条件/);
  assert.match(summary, /自分の登録データを見る/);
  assert.doesNotMatch(summary, /環境レポートを読み込み中/);
});

test('shared archive list keeps public article links clean and includes the standalone feature even without weekly rows', () => {
  const r = {slug:'example', title:'第1号', summary:'概要文', environment:'合成環境', publishedAt:'2026-12-01T00:00:00Z'};
  const render = props => renderToStaticMarkup(React.createElement(ReportList, props));
  assert.match(render({reports:[]}), /href="\/reports\/2026-12-15-deck-comparison"/);
  const html = render({reports:[r]});
  for (const text of [r.title,r.summary,r.environment,'2026/12/01 9:00','href="/reports/example"']) assert.ok(html.includes(text), text);
  assert.match(render({reports:[r],articleQuery:'?tab=reports'}), /href="\/reports\/example\?tab=reports"/);
});
