/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {ReportArticle}=require('../src/components/environment/ReportArticle');
const {listReports,getReport}=require('../src/lib/public-reports');
const server=require('../src/lib/supabase/server');
const slug='2026-12-02-00000000-0000-4000-8000-000000000123';

test('public report HTML escapes editorial copy and omits unsupported sections',()=>{
  const output=renderToStaticMarkup(React.createElement(ReportArticle,{
    copy:{title:'草稿',summary:'概要',overview:'<script>alert("x")</script>',highlights:''},
    facts:{environment:'合成環境',start:'2026-12-01T00:00:00Z',end:'2026-12-02T00:00:00Z',tierStart:'2026-11-28T00:00:00Z',
      total:30,tiers:[],encounters:[],wins:[{name:'<img src=x>',rate:45.2}]},publishedAt:null
  }));
  assert.ok(output.includes('&lt;script&gt;') && output.includes('&lt;img src=x&gt;') && output.includes('45.2%'));
  assert.ok(!output.includes('<script>') && !output.includes('遭遇率 TOP5') && !output.includes('環境の注目点'));
  assert.ok(output.includes('未公開'));
});

test('report loader only requests published archive data, invalid and stopped slugs reveal nothing',async t=>{
  const calls=[];
  t.mock.method(server,'createSupabaseServerClient',async()=>({rpc(name,args){
    calls.push([name,args]);return {abortSignal:async()=>({data:args.p_slug===null?[]:null})};
  }}));
  assert.equal(await getReport('../private'),null);
  assert.deepEqual(calls,[]);
  assert.deepEqual((await listReports()).map(r => r.slug),['2026-12-15-deck-comparison']);
  assert.equal(await getReport(slug),null);
  assert.deepEqual(calls,[['get_environment_reports',{p_slug:null}],['get_editorial_articles',{p_slug:null}],['get_environment_reports',{p_slug:slug}]]);
});
