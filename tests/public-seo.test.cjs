/* eslint-disable @typescript-eslint/no-require-imports */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const server = require('../src/lib/supabase/server');
const {getPublicMeta} = require('../src/lib/public-meta');
const sitemap = require('../src/app/sitemap').default;

test('public matchup loader enforces bounds, inverts judgments and hides stale or unavailable data',async t => {
  const {getPublicMatchups}=require('../src/lib/public-matchups');
  const base={environmentName:'合成環境',periodStart:'2026-10-01T00:00:00Z',periodEnd:'2026-10-05T00:00:00Z',
    publishedAt:'2026-10-06T00:00:00Z',decks:Array.from({length:8},(_,i)=>({name:'Deck '+i,className:'エルフ'})),
    pairs:[-2,-1,0,1,2].map((rating,i)=>({a:0,b:i+1,rating}))};
  let data=base,error=null,calls=0;
  t.mock.method(server,'createSupabaseServerClient',async()=>({rpc(...args){
    assert.deepEqual(args,['get_current_public_environment_matchups']); calls++;
    return {abortSignal:async()=>({data,error})};
  }}));
  const release=await getPublicMatchups(); assert.equal(calls,1);
  for(const {a,b,rating} of base.pairs){
    assert.equal(release.ratings[a][b],rating); assert.equal(release.ratings[b][a],-rating);
  }
  assert.equal(release.ratings[0][0],null);assert.equal(release.ratings[0][7],null);
  for(const pair of [{a:1,b:0,rating:2},{a:3,b:3,rating:0},{a:-1,b:6,rating:1},
    {a:7,b:8,rating:0},{a:6,b:7,rating:null},{a:6,b:7,rating:3},{a:6,b:7,rating:0.5}]) {
    data={...base,pairs:[...base.pairs,pair]};assert.equal(await getPublicMatchups(),null);
  }
  for(data of [null,{...base,publishedAt:'invalid'},{...base,decks:[...base.decks,base.decks[0]]}])
    assert.equal(await getPublicMatchups(),null);
  data=base;error={message:'unavailable'};assert.equal(await getPublicMatchups(),null);
});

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

test('sitemap tracks active matchup publication and omits unknown update times', async t => {
  const date='2026-11-01T01:00:00Z';
  let data={environmentName:'環境',publishedAt:date,periodStart:'2026-10-20T00:00:00Z',periodEnd:date,decks:[],pairs:[]};
  t.mock.method(server,'createSupabaseServerClient',async () => ({rpc(name) {
    if (name==='get_environment_reports'||name==='get_editorial_articles') return {abortSignal:async()=>({data:[]})};
    assert.equal(name,'get_current_public_environment_matchups');
    return {abortSignal:async () => ({data})};
  }}));
  const entries=await sitemap();
  const paths=entries.map(row=>new URL(row.url).pathname);
  const {guideSlugs}=require('../src/lib/deck-guide-paths');
  const guides=Object.values(guideSlugs).map(slug=>'/deck-guides/'+slug);
  assert.equal(new Set(guides).size,guides.length);
  assert.ok(!paths.includes('/deck-guides'));
  assert.deepEqual(paths,['/','/matchups','/meta','/cards',...guides,'/reports','/reports/2026-12-15-deck-comparison','/guide','/privacy','/terms']);
  assert.equal(entries[1].lastModified,date);
  assert.ok(!('lastModified' in entries[0]) && !('lastModified' in entries[2]));
  data=null;
  assert.ok(!('lastModified' in (await sitemap())[1]));
});
