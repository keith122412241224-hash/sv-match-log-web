/* eslint-disable @typescript-eslint/no-require-imports */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const {reviewGraph, reviewArrow} = require('../src/lib/creator/review-graph');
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
    assert.equal(graph.showStats,false);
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
