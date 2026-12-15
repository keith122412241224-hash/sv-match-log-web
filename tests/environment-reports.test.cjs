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

test('each published report links to the author on X once after the article, outside the related navigation', async t => {
  const { default: report } = require('../src/app/reports/[slug]/page');
  const { default: comparison } = require('../src/app/reports/2026-12-15-deck-comparison/page');
  const { default: index } = require('../src/app/reports/page');
  const { guideSlug } = require('../src/lib/report-media');
  const editorial = 'article-00000000-0000-4000-8000-000000000456';
  const date = '2026-12-01T00:00:00Z';
  const facts = {environment:'環境',start:date,end:date,tierStart:date,total:30,tiers:[],encounters:[],wins:[]};
  t.mock.method(server,'createSupabaseServerClient',async()=>({rpc(name,{p_slug}) {
    const base = {slug:p_slug,title:'合成記事',summary:'概要',publishedAt:date,updatedAt:date};
    const data = name === 'get_editorial_articles'
      ? {...base,blocks:[{type:'text',text:'自由記事の本文'}]}
      : {...base,overview:'週次レポートの本文',highlights:'',facts};
    return {abortSignal:async()=>({data:p_slug ? data : []})};
  }}));
  for (const tab of [undefined,'reports']) {
    const searchParams = Promise.resolve({tab});
    const pages = [await comparison({searchParams})];
    for (const id of [guideSlug,slug,editorial]) {
      pages.push(await report({params:Promise.resolve({slug:id}),searchParams}));
    }
    for (const page of pages) {
      const html = renderToStaticMarkup(page);
      const links = html.match(/<a [^>]*href="https:\/\/x\.com\/yuki_swb"[^>]*>/g) ?? [];
      assert.equal(links.length,1);
      assert.match(links[0],/target="_blank"/);
      assert.match(links[0],/rel="noopener noreferrer"/);
      const at = html.indexOf(links[0]);
      assert.ok(html.indexOf('</article>') >= 0 && html.indexOf('</article>') < at);
      assert.ok(at < html.indexOf('aria-label="関連ページ"'));
      assert.match(html.slice(at,html.indexOf('</a>',at)), /ゆっきーのXを見る.*別タブで開く/);
      assert.equal(html.includes('環境レポート一覧に戻る'),tab === 'reports');
    }
  }
  assert.doesNotMatch(renderToStaticMarkup(await index()),/x\.com\/yuki_swb/);
});
