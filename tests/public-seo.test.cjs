/* eslint-disable @typescript-eslint/no-require-imports */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const server = require('../src/lib/supabase/server');
const {getPublicMeta} = require('../src/lib/public-meta');
const sitemap = require('../src/app/sitemap').default;

test('public meta uses one unfiltered RPC and projects only the published fields', async t => {
  const base = {environmentName:'現在の環境',periodStart:'2026-11-01T00:00:00Z',periodEnd:'2026-11-01T00:30:00Z',
    updatedAt:'2026-11-01T00:31:00Z',totalMatches:10,encounters:[{name:'A',rate:10}],wins:[{name:'A',rate:0}]};
  let data = base, error, calls = 0;
  t.mock.method(server,'createSupabaseServerClient',async () => ({rpc(...args) {
    assert.deepEqual(args,['get_current_public_meta']);
    calls++;
    return {abortSignal: async () => ({data,error})};
  }}));
  data={...base,privateReport:'private',wins:[{...base.wins[0],id:'private'}]};
  const {environmentName,...snapshot} = base;
  assert.deepEqual(await getPublicMeta(),{environmentName,snapshot});
  assert.equal(calls,1);
  data={environmentName};
  assert.deepEqual(await getPublicMeta(),{environmentName,snapshot:null});
  for (data of [null,{...base,updatedAt:base.periodStart},{...base,periodStart:base.periodEnd},
    {...base,periodEnd:'bad'},{...base,totalMatches:2},{...base,wins:Array(6).fill(base.wins[0])},
    {...base,wins:[{name:'A',rate:15},{name:'B',rate:16}]},{...base,encounters:[{name:'A',rate:0}]}]) {
    assert.equal(await getPublicMeta(),null);
  }
  data=base;
  error={message:'unavailable'};
  assert.equal(await getPublicMeta(),null);
});

test('sitemap tracks active Tier publication and omits unknown update times', async t => {
  const date='2026-11-01T01:00:00Z';
  let data={environmentName:'環境',publishedAt:date,periodStart:'2026-10-20T00:00:00Z',periodEnd:date,decks:[]};
  t.mock.method(server,'createSupabaseServerClient',async () => ({rpc(name) {
    assert.equal(name,'get_current_public_environment_tiers');
    return {abortSignal:async () => ({data})};
  }}));
  const entries=await sitemap();
  const paths=entries.map(row=>new URL(row.url).pathname);
  assert.deepEqual(paths,['/','/tier','/meta','/guide','/privacy','/terms']);
  assert.equal(entries[1].lastModified,date);
  assert.ok(!('lastModified' in entries[0]) && !('lastModified' in entries[2]));
  data=null;
  assert.ok(!('lastModified' in (await sitemap())[1]));
});
