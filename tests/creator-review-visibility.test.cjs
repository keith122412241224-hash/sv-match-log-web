/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { visibleCorrelation } = require('../src/lib/creator/correlation');
const { reviewMild, reviewGraph, reviewLinks } = require('../src/lib/creator/review-graph');
const { CorrelationArtwork } = require('../src/components/creator/CorrelationArtwork');
require.extensions['.css'] = module => { module.exports = {}; };
const { CorrelationCanvas } = require('../src/components/creator/CorrelationCanvas');

function diagram() {
  // The isolated copy of image A lies directly between the endpoints of the review arrow.
  const nodes = ['A','B','C','D','E','A'].map((imageId, i) => ({
    id: String(i), imageId, x: [100,1600,100,1600,500,850][i], y: i >= 2 && i <= 4 ? 800 : 240,
    width: 160, height: 160
  }));
  const edges = [
    { id: 'ab', sourceNodeId: '0', targetNodeId: '1', visible: true, label: reviewMild, winRate: 62.5, matchCount: 16 },
    { id: 'cd', sourceNodeId: '2', targetNodeId: '3', visible: true, label: '', type: 'bidirectional' },
    { id: 'de', sourceNodeId: '3', targetNodeId: '4', visible: false, label: '非表示' }
  ];
  return { nodes, edges, showNames: true, showTitle: true, showStats: true };
}
const images = ['A','B','C','D','E'].map(id => ({ id, name: 'Deck ' + id, revision: 1 }));
const render = (component, document, props = {}) => renderToStaticMarkup(React.createElement(component,
  { document, images, title: '相関図', ...props }));

test('visibility follows both endpoints of visible arrows by node ID, without changing the saved graph', () => {
  const doc = diagram(), original = structuredClone(doc);
  const visible = visibleCorrelation(doc);
  assert.deepEqual(visible.nodes.map(n => n.id), ['0','1','2','3']);
  assert.deepEqual(visible.edges.map(e => e.id), ['ab','cd']);
  assert.deepEqual(doc, original);
  doc.edges[2].visible = true;
  assert.deepEqual(visibleCorrelation(doc).nodes, original.nodes.slice(0, 5));
});

test('isolated images do not affect PNG paths, measurements, OBS or editor hit areas', () => {
  const doc = diagram();
  const expected = { ...doc, nodes: doc.nodes.slice(0, 4), edges: doc.edges.slice(0, 2) };
  for (const [component, props] of [[CorrelationArtwork, {}], [CorrelationCanvas, { transparent: true }], [CorrelationCanvas, { onSelect() {} }]]) {
    const html = render(component, doc, props);
    assert.equal(html, render(component, expected, props));
    assert.match(html, /62\.5% \/ 16戦/);
    assert.deepEqual([...html.matchAll(/data-artwork-node="(\d+)"/g)].map(m => m[1]), ['0','1','2','3']);
    assert.deepEqual([...html.matchAll(/data-node-id="(\d+)"/g)].map(m => m[1]), props.onSelect ? ['0','1','2','3'] : []);
  }
});

test('hiding the last arrow or starting without arrows leaves no deck, label or handle', () => {
  const doc = diagram();
  for (const edges of [[], doc.edges.map(e => ({ ...e, visible: false }))]) {
    const html = render(CorrelationCanvas, { ...doc, edges }, { onSelect() {} });
    assert.match(html, /data-correlation-artwork/);
    assert.doesNotMatch(html, /data-artwork-node|data-node-id|data-edge-id|data-review-stats|data-correlation-legend|<img|Deck /);
  }
});

test('creation counts and lays out the connected decks while retaining all selected IDs for editing', () => {
  const decks = Array.from({length: 8}, (_, i) => ({ deckId: String(i), imageId: crypto.randomUUID() }));
  const pairs = [
    {a:'6', b:'1', rating:-2}, {a:'1', b:'6', rating:2}, {a:'1', b:'0', rating:1},
    {a:'2', b:'3', rating:0}, {a:'3', b:'4', rating:null}, {a:'0', b:'9', rating:2}
  ];
  for (const strongOnly of [false, true]) {
    const links = reviewLinks(decks, pairs, strongOnly);
    const doc = reviewGraph('相関図', decks, pairs, strongOnly);
    const shown = visibleCorrelation(doc);
    assert.equal(links.length, strongOnly ? 1 : 2);
    assert.equal(shown.edges.length, links.length);
    assert.equal(shown.nodes.length, strongOnly ? 2 : 3);
    assert.deepEqual(doc.nodes.map(n => n.imageId), decks.map(d => d.imageId));
    const subset = decks.filter(d => shown.nodes.some(n => n.imageId === d.imageId));
    const frames = graph => graph.nodes.map(({imageId,x,y,width,height}) => [imageId,x,y,width,height]);
    assert.deepEqual(frames(shown), frames(reviewGraph('相関図', subset, pairs, strongOnly)));
    for (const [i, n] of doc.nodes.entries()) {
      assert.ok(n.x >= 0 && n.y >= 144 && n.x+n.width <= 1920 && n.y+n.height <= 1080);
      for (const b of doc.nodes.slice(i+1)) {
        assert.ok(Math.abs(n.x-b.x) > n.width || Math.abs(n.y-b.y) > n.height);
      }
    }
  }
});
