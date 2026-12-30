/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'),assert=require('node:assert/strict');
const {parseDeckSelection,normalizeDeckSelection,canonicalDeckQuery,DeckSelectionError,MAX_ANALYSIS_DECKS}=require('../src/lib/analysis-deck-selection');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const decks=[{id:id(2),class_name:'ロイヤル'},{id:id(1),class_name:'エルフ'},{id:id(3),class_name:'エルフ'}];
test('deck URL: legacy/all, stable class/catalog order, duplicates, one-item canonical URL',()=>{
 assert.equal(parseDeckSelection(undefined,undefined,decks),null);assert.equal(parseDeckSelection('',undefined,decks),null);
 assert.deepEqual(parseDeckSelection(id(1),undefined,decks),[id(1)]);
 assert.deepEqual(parseDeckSelection(undefined,[id(2),id(1),id(2),id(3)].join(','),decks),[id(1),id(3),id(2)]);
 const a=canonicalDeckQuery(new URLSearchParams({myDeckIds:[id(2),id(1),id(2)].join(','),opponentDeck:''}),decks),b=canonicalDeckQuery(new URLSearchParams({myDeckIds:[id(1),id(2)].join(',')}),decks);assert.equal(a.toString(),b.toString());
 assert.equal(canonicalDeckQuery(new URLSearchParams({myDeckIds:id(1)}),decks).get('myDeck'),id(1));
});
test('deck URL: explicit empty, wrong type, null member, multidimensional, malformed/unknown/conflicting/repeated and excessive IDs fail closed',()=>{
 for(const value of [[],[null],[[id(1)]],['bogus'],[id(9)],Array(MAX_ANALYSIS_DECKS+1).fill(id(1)),{},undefined])assert.throws(()=>normalizeDeckSelection(value,decks),DeckSelectionError);
 for(const q of ['myDeckIds=','myDeck=bad','myDeckIds='+id(9),'myDeck='+id(1)+'&myDeckIds='+id(2),'myDeck=&myDeckIds='+id(2),'myDeck='+id(1)+'&myDeck='+id(1),'myDeckIds='+id(1)+'&myDeckIds='+id(1),'myDeckIds='+id(1)+','])assert.throws(()=>canonicalDeckQuery(new URLSearchParams(q),decks),DeckSelectionError);
 assert.throws(()=>parseDeckSelection([id(1)],undefined,decks),DeckSelectionError);
 const all=Array.from({length:60},(_,i)=>({id:id(i)})),q=canonicalDeckQuery(new URLSearchParams({myDeckIds:all.map(d=>d.id).join(','),opponentDeckIds:all.map(d=>d.id).join(',')}),all);assert.ok(q.toString().length<5000);assert.equal(normalizeDeckSelection(all.map(d=>d.id),all).length,60);
});
