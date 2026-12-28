/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test'), assert = require('node:assert/strict');
const React = require('react'), { renderToStaticMarkup: render } = require('react-dom/server');
const { buildEnvironmentMatrix: build } = require('../src/lib/environment-matrix');
const { buildWinRateMatrixFromAggregates: personal } = require('../src/lib/matchup-aggregates');
const { MatchupMatrix } = require('../src/components/MatchupMatrix');
// The two historical snapshots predate the site rename and had a PNG download button.
// Keep every other byte of the guest table and its controls under comparison.
const guestBaseline = html => html.replace('>SV Match Log Web</div>', '>SV Match Log</div>')
  .replace(/<button\b[^>]*>(?:(?!<\/button>)[\s\S])*?PNG保存<\/button>/, '');
// The old renderer imports modules removed with the export feature. Its static
// rendering never calls into them. Strip only these imports from the fixture.
const guestSource = source => source.replace(/^import [^\n]+ from "@\/(?:components\/PngSharePreview|lib\/matrix-png)";$/gm, '');
const { beforeDensity } = require('./matrix-density-render.cjs');
const decks = ['a','b','c'].map(id => ({ id, name: id.toUpperCase(), class_name: 'エルフ' }));
const group = (a,b,total,wins) => ({ myDeckId:a, opponentDeckId:b, total,wins });
const payload = groups => ({ version:1, totalMatches:groups.reduce((sum,g)=>sum+g.total,0), groups });
const at = (rows,a,b) => rows.find(r=>r.myDeck.id===a).cells.find(c=>c.opponentDeckId===b);
const opposite = { favored:'unfavored', slightly_favored:'slightly_unfavored', even:'even', slightly_unfavored:'slightly_favored', unfavored:'favored' };

test('environment combines wins and reversed losses, preserves registered total and immutable source',()=>{
  const data=payload([group('a','b',10,6),group('b','a',4,1),group('a','a',3,2),group(null,'b',2,1),group('hidden','a',1,1)]);
  const before=structuredClone(data);data.groups.forEach(Object.freeze);Object.freeze(data.groups);Object.freeze(data);
  const rows=build(data,decks),a=at(rows,'a','b'),b=at(rows,'b','a');
  assert.equal(a.total,14);assert.equal(a.wins,9);assert.equal(b.total,14);assert.equal(b.wins,5);
  assert.equal(a.displayWinRate,64.3);assert.equal(b.displayWinRate,35.7);
  assert.equal(a.winRate+b.winRate,100);assert.deepEqual(data,before);assert.equal(data.totalMatches,20);
  assert.equal(at(rows,'a','a').total,3);assert.deepEqual(rows.map(r=>r.myDeck.id),['a','b','c']);
  assert.equal(rows.flatMap(r=>r.cells).length,9);
  assert.deepEqual(at(build(data,[...decks].reverse()),'a','b'),a);
});

test('one direction fills its reverse; zero/full wins, half ties and count-independent symmetric bands',()=>{
  for(const total of [1,4,5,16,20,100,2000]) for(let wins=0;wins<=total;wins++) {
    const rows=build(payload([group('b','a',total,wins)]),decks),a=at(rows,'a','b'),b=at(rows,'b','a');
    assert.equal(a.total,total);assert.equal(a.wins,total-wins);assert.equal(b.wins,wins);
    assert.equal(Math.round(a.displayWinRate*10)+Math.round(b.displayWinRate*10),1000);
    assert.equal(a.winRate+b.winRate,100);assert.equal(opposite[a.band],b.band);
    // Integer oracle avoids 11/20*100 becoming 55.00000000000001.
    const percent=(total-wins)*100;
    assert.equal(a.band,percent>60*total?'favored':percent>55*total?'slightly_favored':percent>=45*total?'even':percent>=40*total?'slightly_unfavored':'unfavored');
  }
  const rows=build(payload([group('a','b',16,1)]),decks);
  assert.equal(at(rows,'a','b').displayWinRate,6.3);assert.equal(at(rows,'b','a').displayWinRate,93.7);
  for(const [wins,total] of [[0,1],[1,1],[2,4],[10,20],[15,25],[30,50]]) {
    const cell=at(build(payload([group('a','b',total,wins)]),decks),'a','b');
    const scaled=at(build(payload([group('a','b',total*10,wins*10)]),decks),'a','b');
    assert.equal(cell.band,scaled.band);
  }
});

test('exact 40/45/50/55/60 boundaries and adjacent fractions have complementary colors',()=>{
  const expected=[[799,'unfavored'],[800,'slightly_unfavored'],[899,'slightly_unfavored'],[900,'even'],[1000,'even'],[1100,'even'],[1101,'slightly_favored'],[1200,'slightly_favored'],[1201,'favored']];
  for(const [wins,band] of expected) {
    const rows=build(payload([group('a','b',2000,wins)]),decks);
    assert.equal(at(rows,'a','b').band,band);assert.equal(at(rows,'b','a').band,opposite[band]);
  }
  const large=at(build(payload([group('a','b',Number.MAX_SAFE_INTEGER,1)]),decks),'a','b');
  assert.equal(large.displayWinRate,0);assert.equal(large.band,'unfavored');
});

test('personal and guest tables keep deck selection, empty cells and mirror counts without exporting',()=>{
  const rows=personal(payload([group('a','a',10,7),group('a','b',2,1)]),decks,decks);
  for(const analysisMode of [undefined,'direct','combined']) {
    const html=render(React.createElement(MatchupMatrix,{rows,opponentDecks:decks,analysisMode,
      createdAtLabel:'2026/12/28',environmentName:'検証環境',populationLabel:'ランク：A'}));
    const text=html.replace(/<[^>]+>/g,'');
    for(const label of ['表示するデッキ','全表示','全非表示','検証環境','ランク：A','未対戦','70%','50%']) {
      assert.ok(text.includes(label),label);
    }
    assert.ok(text.includes(analysisMode==='combined'?'7勝 / 10件':'7勝 / 10戦'));
    assert.doesNotMatch(html,/PNG|data-png-|画像の保存|download=/);
  }
});

test('guest controls and mirror cells match the historical table except for export and branding',()=>{
  const cp=require('node:child_process'),Module=require('node:module'),path=require('node:path'),ts=require('typescript');
  const file='src/components/MatchupMatrix.tsx',filename=path.resolve(file),baseline=new Module(filename,module);
  baseline.filename=filename;baseline.paths=module.paths;
  baseline._compile(ts.transpileModule(guestSource(cp.execFileSync('git',['show','bdbeafc:'+file],{encoding:'utf8'})),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
  for(const title of ['対面勝率表','ゲスト対面勝率表'])for(const wins of [0,4,5,9,10,11,12,13,20]) {
    const props={rows:personal(payload([group('a','a',20,wins),group('a','b',20,wins),group('b','a',1,1)]),decks,decks),opponentDecks:decks,title,createdAtLabel:'2026/11/16'};
    assert.equal(beforeDensity(render(React.createElement(MatchupMatrix,props))),guestBaseline(render(React.createElement(baseline.exports.MatchupMatrix,props))));
  }
});

test('optional header stays hidden without changing legacy guest values',()=>{
  const cp=require('node:child_process'),Module=require('node:module'),path=require('node:path'),ts=require('typescript');
  const file='src/components/MatchupMatrix.tsx',filename=path.resolve(file),baseline=new Module(filename,module);
  baseline.filename=filename;baseline.paths=module.paths;
  baseline._compile(ts.transpileModule(guestSource(cp.execFileSync('git',['show','d2421c0:'+file],{encoding:'utf8'})),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
  for(const wins of [0,4,5,9,10,11,12,13,20]) {
    const data=payload([group('a','a',20,wins),group('a','b',20,wins),group('b','a',1,1)]);
    const props={rows:personal(data,decks,decks),opponentDecks:decks,environmentName:'変動する環境名',createdAtLabel:'2030/12/31',populationLabel:`対象登録戦績: ${data.totalMatches}件`};
    const before=guestBaseline(render(React.createElement(baseline.exports.MatchupMatrix,props)));
    const after=render(React.createElement(MatchupMatrix,{...props,showSupplementaryInfo:false}));
    const expected=before.replace(/<header\b[\s\S]*?<\/header>/,header=>header.replace(/<p\b[^>]*>[\s\S]*?<\/p>/g,''));
    assert.equal(beforeDensity(after),expected,'legacy controls and display remain exact');
    assert.doesNotMatch(after,/変動する環境名|2030\/12\/31|対象登録戦績|登録戦績ベース|作成日/);
    assert.match(after,/>対面勝率表<\/h2>/);
  }
});

test('personal tables retain all decks and small samples without highlighting',()=>{
  const list = 'abcdefghij'.split('').map(id => ({id,name:id,class_name:'エルフ'}));
  const data = payload([group('a','b',1,1),group('a','c',9,0),group('a','d',10,10)]);
  for(const mode of ['direct','combined']) {
    const rows=personal(data,list,list);
    const html=render(React.createElement(MatchupMatrix,{rows,opponentDecks:list,analysisMode:mode}));
    const cells=[...html.matchAll(/<td class="([^"]+)"[^>]*>([\s\S]*?)<\/td>/g)];
    assert.equal(cells.length,100);
    assert.match(cells[1][1],/bg-white/);
    assert.match(cells[2][1],/bg-white/);
    assert.match(cells[3][1],/bg-emerald-700/);
    assert.match(cells[1][2],mode==='combined'?/1勝 \/ 1件/:/1勝 \/ 1戦/);
    assert.doesNotMatch(html,/有利|不利|五分/);
    assert.doesNotMatch(html,/PNG保存/);
  }
});

test('review exposes a single judgment matrix with drill-down and no measured or export buttons',()=>{
  const { ReviewReport }=require('../src/components/environment-review/ReviewReport');
  const list='abcdefghi'.split('').map((deckId,i)=>({deckId,name:deckId.toUpperCase(),className:'エルフ',encounterRate:10-i,winRate:50}));
  const snapshot={environmentId:'env',environmentName:'検証環境',periodStart:'2026-12-24T01:00:00Z',
    asOf:'2026-12-28T03:00:00Z',matchCount:30,decks:list,pairs:[{a:'a',b:'b',count:10,winRate:60}]};
  const evaluation={overview:{facts:'テスト'},decks:list.map(({deckId})=>({deckId,tier:1,reason:'判定'})),
    pairs:[{a:'a',b:'b',rating:1,reason:'テスト'}]};
  const publication={published_at:snapshot.asOf,payload:{snapshot,evaluation,previousTiers:{}}};
  const html=render(React.createElement(ReviewReport,{publication}));
  assert.equal((html.match(/<table /g)||[]).length,1);
  assert.equal((html.match(/<td /g)||[]).length,64);
  assert.doesNotMatch(html,/PNG保存|data-png-|>実測勝率<\/button>|>総合評価<\/button>/);
  for(const label of ['id="review-matrix"','総合対面相性表','全9デッキを表示','2026/12/28 12:00 JST','A 対 B 微有利','B 対 A 微不利']) {
    assert.ok(html.includes(label),label);
  }
});
