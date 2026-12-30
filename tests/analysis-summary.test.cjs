/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'),assert=require('node:assert/strict'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const {AnalysisRateBar}=require('../src/components/analysis/AnalysisRateBar');
test('rate encoding preserves zero, midpoint, full, absent and low-sample values',()=>{
 for(const [rate,lowSample,color] of [[0,false,'red'],[50,false,'slate'],[100,false,'emerald'],[100,true,'slate'],[null,false,'slate']]){
  const html=renderToStaticMarkup(React.createElement(AnalysisRateBar,{rate,lowSample}));
  if(rate===null)assert.doesNotMatch(html,/width:/);else{assert.ok(html.includes(`width:${rate}%`));assert.ok(html.includes('bg-'+color));}
 }
});

test('unclassified-only opponents provide an ID-specific empty navigation target without synthesizing matchup counts',()=>{
 const {AnalysisMatchups}=require('../src/components/analysis/AnalysisMatchups');
 const deck={id:'a',name:'同名デッキ',class_name:'エルフ'};
 const html=renderToStaticMarkup(React.createElement(AnalysisMatchups,{matrix:[{myDeck:deck,cells:[]}],decks:[deck],selectedDeckId:'',combined:false,reveal:{deckId:'a'}}));
 assert.match(html,/data-matchup-empty-target="a"/);assert.match(html,/現在の表示条件に該当する対面はありません/);
 assert.doesNotMatch(html,/data-matchup-cell/);
});
