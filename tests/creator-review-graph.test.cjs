/* eslint-disable @typescript-eslint/no-require-imports */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const {reviewGraph, reviewArrow, reversedEdge, restoreReviewValues} = require('../src/lib/creator/review-graph');
const {parseCorrelation} = require('../src/lib/creator/correlation');
const {CorrelationArtwork} = require('../src/components/creator/CorrelationArtwork');

function decks(count) {
  return Array.from({length:count}, (_, index) => ({
    deckId: String(index), imageId: crypto.randomUUID(), name: 'デッキ' + index
  }));
}
const pairs = [
  {a:'2', b:'0', rating:-2}, {a:'0', b:'2', rating:2},
  {a:'1', b:'0', rating:1}, {a:'1', b:'2', rating:0},
  {a:'3', b:'1', rating:-1}, {a:'3', b:'2', rating:2},
  {a:'0', b:'3', rating:null}, {a:'0', b:'4', rating:2}
];

test('review arrows use the favorable side of the signed judgment, once per selected pair', () => {
  const selection = decks(4);
  for (const strongOnly of [false,true]) {
    const graph = reviewGraph('相関図', selection, pairs, strongOnly);
    const saved = parseCorrelation(JSON.parse(JSON.stringify(graph)));
    assert.deepEqual(saved,graph);
    assert.equal(graph.showStats,true);
    assert.equal(graph.showLabels,false);
    const index = id => graph.nodes.findIndex(n => n.id === id);
    const arrows = graph.edges.map(e => {
      assert.equal(e.matchCount,null);
      assert.equal(e.winRate,null);
      assert.equal(e.type,'forward');
      assert.ok(e.visible);
      return [index(e.sourceNodeId),index(e.targetNodeId),e.label];
    });
    const expected = [[0,2,'◎ かなり有利'],[1,0,'○ やや有利'],[1,3,'○ やや有利'],[3,2,'◎ かなり有利']];
    assert.deepEqual(arrows, strongOnly ? [expected[0],expected[3]] : expected);
  }
});

test('automatic layout is stable and keeps all icons and labels separate on the artwork', () => {
  for (let count = 1; count <= 30; count++) {
    const selection = decks(count);
    const ratings = selection.flatMap(({deckId:a}, i) =>
      selection.slice(i+1).map(({deckId:b}, j) => ({a,b,rating:(i+j)%5-2})));
    const create = () => parseCorrelation(reviewGraph('相関図',selection,ratings,false)).nodes.map(n => (
      {x:n.x,y:n.y,width:n.width,height:n.height,imageId:n.imageId}
    ));
    const result = create();
    assert.deepEqual(result,create());
    assert.deepEqual(result.map(n=>n.imageId),selection.map(deck=>deck.imageId));
    for (const [i,n] of result.entries()) {
      assert.ok(n.x >= 0 && n.y >= 144 && n.x+n.width <= 1920 && n.y+n.height <= 1080);
      for (const b of result.slice(i+1)) {
        assert.ok(Math.abs(n.x-b.x)>n.width || Math.abs(n.y-b.y)>n.height);
      }
    }
  }
});

test('review arrows detour around other deck images and follow manual repositioning', () => {
  const [left,middle,right] = [80,820,1560].map(x=>({x, y:480, width:180, height:180}));
  const route = () => reviewArrow(left,right,[left,middle,right],true);
  assert.ok(Math.abs(route().label.y+14-570)>105);
  middle.y = 200;
  assert.equal(route().label.y+14,570);
  assert.ok(!route().d.includes('NaN'));
});

test('strength survives rendering with labels off, while ordinary manual edges keep their line', () => {
  const graph = parseCorrelation(reviewGraph('相関図', decks(4), pairs, false));
  const render = () => renderToStaticMarkup(React.createElement(CorrelationArtwork,{document:graph,images:[]}));
  const html = render();
  assert.match(html,/stroke="#fbbf24" stroke-width="10"/);
  assert.match(html,/stroke="#38bdf8" stroke-width="5"/);
  assert.match(html,/かなり有利/);
  assert.match(html,/やや有利/);
  assert.doesNotMatch(html,/<text/);
  graph.edges = [graph.edges[0]];
  assert.doesNotMatch(render(),/やや有利/);
  graph.edges = [{...graph.edges[0],label:'有利'}];
  const manual = render();
  assert.match(manual,/<line [^>]*stroke-width="4"/);
  assert.doesNotMatch(manual,/かなり有利|やや有利/);
});

test('review stats follow the arrow source, round once, and survive save, reload and reversal', () => {
  const observed = [
    {a:'0', b:'1', rating:2, winRate:62.5, count:16},
    {a:'0', b:'2', rating:-1, winRate:100/3, count:3},
    {a:'0', b:'3', rating:1, winRate:0, count:2},
    {a:'1', b:'2', rating:-2, winRate:0, count:8},
    {a:'1', b:'3', rating:2, winRate:null, count:0},
  ];
  const graph = parseCorrelation(JSON.parse(JSON.stringify(reviewGraph('テスト', decks(4), observed, false))));
  const values = doc => doc.edges.map(e => [e.winRate,e.matchCount]);
  assert.deepEqual(values(graph), [[62.5,16],[66.7,3],[0,2],[100,8],[null,0]]);
  assert.deepEqual(values({edges:graph.edges.map(reversedEdge)}), [[37.5,16],[33.3,3],[100,2],[0,8],[null,0]]);
  assert.deepEqual(graph.edges.map(reversedEdge).map(reversedEdge),graph.edges);
  assert.equal(reversedEdge({...graph.edges[0],dataSource:'manual'}).winRate,62.5);
  const html = renderToStaticMarkup(React.createElement(CorrelationArtwork,{document:graph,images:[]}));
  for(const text of ['62.5% / 16戦','66.7% / 3戦','0% / 2戦','100% / 8戦','実績なし']) assert.ok(html.includes(text));
});

test('a saved graph can recover only missing review stats while retaining edits and manual arrows', () => {
  const entries = decks(4);
  const doc = reviewGraph('保存作品',entries,pairs,false);
  doc.showStats=false;
  doc.nodes[0].x=123;
  doc.edges[1].matchCount=100;
  doc.edges[2].dataSource='manual';
  doc.edges[3].label='手動';
  const original = structuredClone(doc);
  const deckByImage=new Map(entries.map(d=>[d.imageId,d.deckId]));
  const rows=pairs.map(p=>({...p,count:16,winRate:62.5}));
  const {restored,document} = restoreReviewValues(doc,deckByImage,rows.slice(0,1).concat(rows.slice(2)));
  assert.equal(restored,1);
  assert.deepEqual(document.edges[0],{...doc.edges[0],winRate:37.5,matchCount:16});
  assert.deepEqual(document.edges.slice(1),doc.edges.slice(1));
  assert.deepEqual(document.nodes,doc.nodes);
  assert.equal(document.showStats,true);
  assert.deepEqual(doc,original);
  assert.equal(restoreReviewValues(document,deckByImage,rows).restored,0);
  assert.equal(restoreReviewValues(doc,new Map(),rows).document,doc);
});
