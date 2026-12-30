/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const React = require('react');

function stub(path, exports) {
  const id = require.resolve(path);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
require.extensions['.css'] = module => { module.exports = {}; };
let admin = false;
let reads = 0;
let publications = 0;
const current = {id:'current', allow_match_input:true, created_at:'2026-01-01T12:00:00Z'};
let environments = [current];
const { CreatorError } = require('../src/lib/creator/server');
stub('../src/lib/creator/server', {
  CreatorError,
  requireCreatorPage: async () => {
    if (!admin) throw new Error('denied');
    return { client: {} };
  }
});
stub('../src/components/AppHeader', {AdminPageLayout: ({children}) => React.createElement('main',null,children)});
stub('../src/lib/data', {getEnvironments: async () => {
  reads++;
  return environments;
}});
let edition = null;
stub('../src/lib/environment-review/workflow', {publicationFor: async (_,id) => {
  publications++;
  assert.equal(id,'current');
  return edition;
}});
const hub = require('../src/app/admin/creator/obs-sets/page').default;
const studio = require('../src/app/admin/creator/page').default;
const obs = require('../src/app/admin/obs/live/[view]/page').default;
const query = (view,params = {}) => ({params:Promise.resolve({view}),searchParams:Promise.resolve(params)});
const render = async node => renderToStaticMarkup(await node);

test('studio, legacy links, fixed OBS routes and URL tools authorize before reading editions', async () => {
  for (const route of [
    studio, hub, obs, ...['tier','images','correlation','correlation/[id]','tier/[id]/correlation']
      .map(path => require('../src/app/admin/creator/' + path + '/page').default)
  ]) await assert.rejects(() => route(query('tier')), /denied/);
  assert.equal(reads,0);
});

test('manager offers three fixed links without reading or saving works or publications', async () => {
  admin = true;
  const html = await render(hub());
  for (const path of ['live/tier','live/correlation','environment']) {
    assert.ok(html.includes('href="/admin/obs/'+path+'"'));
  }
  assert.doesNotMatch(html,/セットを保存|画像ライブラリ|セットを削除|作品一覧/);
  assert.equal(reads,0);
});

test('no confirmed edition disables PNG, new load follows the next edition, no editor controls in OBS', async () => {
  admin = true;
  const empty = await render(studio(query('tier')));
  assert.match(empty,/確定版がありません/);
  assert.match(empty,/<button[^>]*disabled=""[^>]*>[^]*PNG保存/);
  assert.doesNotMatch(empty,/data-tier-artwork/);
  assert.match(await render(obs(query('tier'))),/確定版がありません/);
  edition = {
    as_of:'2026-12-27T23:30:00Z',run_id:'edition',
    payload: {
      snapshot: {environmentId:'current',environmentName:'テスト',decks:['a','b'].map(deckId => ({
        deckId,name:deckId,className:'エルフ',encounterRate:20
      })), pairs:[{a:'a',b:'b',winRate:60,count:15}]},
      evaluation: {decks:[{deckId:'a',tier:1},{deckId:'b',tier:2}],pairs:[{a:'a',b:'b',rating:1}]}
    }
  };
  const before = await render(obs(query('tier')));
  assert.match(before,/data-live-tier="1"/);
  assert.match(before,/data-live-tier="2"/);
  assert.doesNotMatch(before,/PNG保存|管理ホーム|<button|creator\/images/);
  edition.payload.evaluation.decks[1].tier = 1;
  const after = await render(obs(query('tier')));
  assert.doesNotMatch(after,/data-live-tier="2"/);
  const html = await render(obs(query('correlation',{transparent:'1'})));
  assert.match(html,/60% \/ 15戦/);
  assert.match(html,/background: transparent !important/);
  assert.doesNotMatch(html,/data-node-id|<button|creator\/images/);
  assert.doesNotMatch(await render(obs(query('correlation',{stats:'0'}))),/60% \/ 15戦/);
  edition.payload.snapshot.environmentId = 'previous';
  assert.doesNotMatch(await render(obs(query('tier'))),/data-tier-artwork/);
});

test('studio and saved OBS links stop during a gap and recover only with the active confirmed edition', async t => {
  const boundary = Date.parse('2026-12-30T17:00:00+09:00');
  let now = boundary - 1;
  t.mock.method(Date, 'now', () => now);
  admin = true;
  environments = [{...current, match_input_end_at:new Date(boundary).toISOString()}];
  edition = { as_of:'2026-12-28T00:00:00Z', run_id:'valid', payload:{
    snapshot:{ environmentId:'current', environmentName:'切替前', decks:[{deckId:'a', name:'使用中', className:'エルフ'}] },
    evaluation:{ decks:[{deckId:'a',tier:1}], pairs:[] }
  }};
  const saved = query('tier',{ environment:'current', runId:'valid', title:'0', transparent:'1' });
  assert.match(await render(obs(saved)), /data-tier-artwork/);
  now = boundary;
  const before = publications;
  for (const page of [studio(saved), obs(saved), obs(query('correlation'))]) {
    const html = await render(page);
    assert.match(html, /受付中の環境がありません/);
    assert.doesNotMatch(html, /切替前|data-tier-artwork|data-correlation-artwork/);
    if (html.includes('PNG保存')) assert.match(html, /<button[^>]*disabled=""[^>]*>[^]*PNG保存/);
  }
  environments = null;
  assert.match(await render(obs(saved)), /取得できません/);
  assert.equal(publications,before);
  environments = [current];
  assert.match(await render(obs(saved)), /data-tier-artwork/);
});
