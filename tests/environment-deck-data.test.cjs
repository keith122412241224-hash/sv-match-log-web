/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'),assert=require('node:assert/strict'),React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server');
const {EnvironmentData,TrendText,filterEnvironmentDeckRows:filter}=require('../src/components/environment/EnvironmentData');
const {buildEnvironmentViewV4,parseEnvironmentDashboardV4}=require('../src/lib/environment-dashboard-v4');
const {deckTrend}=require('../src/lib/environment-dashboard');
const f=require('./environment-deck-data-fixture.cjs'),args={p_environment_id:f.environments[0].id,p_period:'7d',p_rank_filters:['unranked']};
const data=()=>parseEnvironmentDashboardV4(f.dashboard(args),{environment:args.p_environment_id,period:'7d',ranks:['unranked']});
const defaults={selectedClasses:[],trend:'all',sort:'encounter',grouped:false};

test('deck display combines every class/trend/sort without mutating aggregates and keeps unknown comparisons separate',()=>{
 const d=data(),original=structuredClone(d),rows=buildEnvironmentViewV4(d).rows.filter(r=>r.key!==f.id(242)),before=structuredClone(rows);
 const classes=f.classes.map(c=>c??'クラス未設定');
 for(let mask=0;mask<2**classes.length;mask++)for(const trend of ['all','increase','decrease','flat'])for(const sort of ['encounter','win','delta','count']){
  const selectedClasses=classes.filter((_,i)=>mask&(1<<i)),actual=filter(rows,{...defaults,selectedClasses,trend,sort});
  const selected=rows.filter(r=>(selectedClasses.length===0||selectedClasses.includes(r.className??'クラス未設定'))&&(trend==='all'||r.trend.state===trend));
  assert.deepEqual(actual.map(r=>r.key).sort(),selected.map(r=>r.key).sort());
  const metric=r=>sort==='encounter'?r.encounterRate:sort==='win'?r.winRate:sort==='count'?r.current.winrate.evaluationCount:r.trend.delta===null?-Infinity:Math.abs(r.trend.delta);
  for(let i=1;i<actual.length;i++)assert(metric(actual[i-1])>=metric(actual[i]));
 }
 assert.deepEqual(rows,before);assert.deepEqual(d,original);
 assert.equal(filter([{...rows[0],className:'unknown-class'}],{...defaults,selectedClasses:['クラス未設定','ドラゴン']}).length,1);
 assert(filter(rows,{...defaults,sort:'delta'}).slice(-2).every(r=>r.trend.delta===null));
 assert(filter(rows,{...defaults,trend:'flat'}).every(r=>!['no_previous','no_current','no_comparison','insufficient'].includes(r.trend.state)));
 const tied=filter([rows[1],rows[4]],defaults);assert.deepEqual(filter([...tied].reverse(),defaults),tied);
});
test('compact display preserves exact +/-0.5pp thresholds, comparison rates, missing data and sample notes',()=>{
 const d=data(),row=d.decks[0],total={status:'available',totalMatches:1000};
 for(const [current,previous,state]of [[15,10,'increase'],[10,15,'decrease'],[14,10,'flat']]){
  row.current.encounter.count=current;row.previous.encounter.count=previous;
  assert.equal(deckTrend(row,total,total).state,state);
 }
 assert.equal(deckTrend(row,{status:'available',totalMatches:29},total).state,'insufficient');
 const html=render(React.createElement(EnvironmentData,{data:data(),activeDeckIds:f.decks.filter(x=>x.is_active).map(x=>x.id)}));
 for(const s of ['↑ 増加','↓ 減少','→ 横ばい','前期間の観測なし','今期の観測なし','サンプル不足','対象戦績数','クラス未設定'])assert(html.includes(s),s);
 for(const s of ['表示条件はこの一覧だけ','対象戦績数は勝率計算','集計について','1戦から2件','ポイント','相手としての観測：','environment-count-help','environment-deck-help'])assert(!html.includes(s),s);
 assert.equal((html.match(/<details/g)||[]).length,1);assert(!html.slice(html.indexOf('デッキ別データ</h2>')).includes('<details'));
 for(const [state,previous,current,color]of [['increase',16.55,19.1,'text-emerald-800'],['decrease',19.1,16.55,'text-blue-800'],['flat',19.1,19.1,'text-muted']]){
  const trendHtml=render(React.createElement(TrendText,{trend:{state,previous,current,delta:current-previous}}));
  assert(trendHtml.includes(`前期間 ${previous.toFixed(1)}% → 今期 ${current.toFixed(1)}%`));assert(trendHtml.includes(color));assert(!trendHtml.includes('ポイント'));
 }
 assert(!html.includes('無効なデッキ'));
 assert(!render(React.createElement(TrendText,{trend:{state:'no_comparison',current:null,previous:null,delta:null}})).includes('ポイント'));
 const all=f.dashboard({...args,p_period:'all'});assert(buildEnvironmentViewV4(all).rows.every(r=>r.trend===null));
 for(const mode of ['empty','no-previous']){const x=f.dashboard(args,mode),rows=buildEnvironmentViewV4(x).rows;assert.equal(filter(rows,{...defaults,trend:'flat'}).length,0);}
});
test('class buttons and deck icons reuse the seven original assets with accessible names and unknown-class fallback',()=>{
 const fs=require('node:fs'),{SHADOWVERSE_CLASSES}=require('../src/lib/constants'),{classIconSrc}=require('../src/components/ClassIcon');
 const html=render(React.createElement(EnvironmentData,{data:data(),activeDeckIds:f.decks.filter(x=>x.is_active).map(x=>x.id)}));
 for(const c of SHADOWVERSE_CLASSES){assert(fs.existsSync('public'+decodeURIComponent(classIconSrc(c))));assert(html.includes(`alt="${c}"`));assert(html.includes(`aria-label="${c}" title="${c}" aria-pressed="false"`));}
 assert(html.includes('aria-label="すべて" title="すべて" aria-pressed="true"'));assert(html.includes('選択中：すべて'));
 assert(html.includes('role="img" aria-label="クラス未設定" title="クラス未設定"'));
});

test('summary highlights the exact total and retains every existing period/date/rank note inside closed details',()=>{
 const periods={
  '24h':['直近24時間','10/02','10/01'], '3d':['直近3日','09/30','09/27'],
  '7d':['直近7日','09/26','09/19'], '30d':['直近30日','09/03','08/04'], all:['環境全期間']
 };
 for(const period of ['24h','3d','7d','30d','all'])for(const endSource of ['now','configured'])for(const mode of ['full','empty']){
  const d=f.dashboard({...args,p_period:period},mode);d.endSource=endSource;const props={data:d,activeDeckIds:f.decks.map(x=>x.id)},original=structuredClone(d);
  const summary=Component=>render(React.createElement(Component,props)).match(/<section aria-label="集計条件"[^>]*>(.*?)<\/section>/s)[1];
  const now=summary(EnvironmentData),paragraphs=s=>[...s.matchAll(/<p\b[^>]*>(.*?)<\/p>/gs)].map(m=>m[1]);
  const [label,current,previous]=periods[period];
  const expected=['各クラスの「その他」はランキングに掲載しません。登録戦績と遭遇率の分母には含め、対戦した標準デッキの勝敗も集計します。',
    '集計対象：2026/10/03 12:00まで（JST）'];
  if(period!=='all')expected.push(`今期：2026/${current} 12:00 ～ 2026/10/03 12:00（終了時刻は含みません）`,
    `前期間：2026/${previous} 12:00 ～ 2026/${current} 12:00（JST）`);
  if(endSource==='configured')expected.push('集計基準：設定した集計終了時点（2026/10/03 12:00 JST）');
  if(period==='all') expected.push('全期間では前期間比較を行いません。終了時刻は含みません。');
  expected.push((endSource==='now'?'30分単位の集計対象時刻です。':'')+'ランクは登録者の対戦時点の条件で、「すべて」は未登録も含みます。');
  assert.deepEqual(paragraphs(now),[label+' / カスタム（1区分）',...expected]);
  const details=now.match(/<details>(.*?)<\/details>/s)[1];assert(details.includes('集計の詳細'));assert.deepEqual(paragraphs(details),paragraphs(now).slice(1));
  assert.doesNotMatch(now,/<details[^>]*\bopen/);assert.match(now,/<dt[^>]*>登録戦績<\/dt>/);
  assert.equal(now.match(/<dd[^>]*>(.*?)<\/dd>/s)[1],mode==='empty'?'データなし':'1,000件');assert.match(now,/<dd[^>]*text-4xl[^>]*font-bold/);
  assert.deepEqual(d,original);
 }
});
