/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'),assert=require('node:assert/strict'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const {AnalysisRateBar}=require('../src/components/analysis/AnalysisRateBar');
test('rate encoding preserves zero, midpoint, full, absent and low-sample values',()=>{
 for(const [rate,lowSample,color] of [[0,false,'red'],[50,false,'slate'],[100,false,'emerald'],[100,true,'slate'],[null,false,'slate']]){
  const html=renderToStaticMarkup(React.createElement(AnalysisRateBar,{rate,lowSample}));
  if(rate===null)assert.doesNotMatch(html,/width:/);else{assert.ok(html.includes(`width:${rate}%`));assert.ok(html.includes('bg-'+color));}
 }
});
test('exact presentation scope: all other product files including guest, aggregation, API and DB unchanged',()=>{
 const cp=require('node:child_process'),s=require('./analysis-summary-scope.cjs');
 Object.keys(s.hashes).forEach(f=>s.read(f));
 const changed=cp.execFileSync('git',['diff','--name-only',s.base,'--','src','supabase','package.json','package-lock.json'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
 const added=cp.execFileSync('git',['ls-files','--others','--exclude-standard','--','src','supabase'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
 const seo=require('./public-seo-scope.cjs');
 seo.verify();
 // Check header and encounter links against their respective navigation and effective-period hashes.
 const navigation = ['src/app/admin/page.tsx','src/components/AppHeader.tsx','src/components/AppShell.tsx','src/components/environment/PublicEncounterCard.tsx'];
 for (const file of navigation) require('./theme-source.cjs').beforeEffective(file,require('node:fs').readFileSync(file,'utf8'));
 assert.deepEqual([...new Set([...changed,...added])].sort(),[...Object.keys(s.hashes),...Object.keys(seo.files),...navigation].sort());
});

test('historical UI projection rejects arbitrary edits to every new or changed component',()=>{
 const s=require('./analysis-summary-scope.cjs'),fs=require('node:fs');
 for(const f of Object.keys(s.hashes))assert.throws(()=>s.read(f,fs.readFileSync(f,'utf8')+'x'),/unreviewed analysis summary UI/);
});
test('unclassified-only opponents provide an ID-specific empty navigation target without synthesizing matchup counts',()=>{
 const {AnalysisMatchups}=require('../src/components/analysis/AnalysisMatchups');
 const deck={id:'a',name:'同名デッキ',class_name:'エルフ'};
 const html=renderToStaticMarkup(React.createElement(AnalysisMatchups,{matrix:[{myDeck:deck,cells:[]}],decks:[deck],selectedDeckId:'',combined:false,reveal:{deckId:'a'}}));
 assert.match(html,/data-matchup-empty-target="a"/);assert.match(html,/現在の表示条件に該当する対面はありません/);
 assert.doesNotMatch(html,/data-matchup-cell/);
});
