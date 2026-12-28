/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { CorrelationArtwork } = require('../src/components/creator/CorrelationArtwork');
const { reviewMild, reviewStrong } = require('../src/lib/creator/review-graph');

function diagram() {
  const nodes = [[100,240], [1660,840], [100,840], [1660,240], [880,840]].map(([x,y], i) =>
    ({id:String(i), imageId:String(i), x,y, width:160, height:160}));
  const edges = [[0,1,62.5,16], [2,3,100,5], [2,4,0,7], [4,1,null,0]].map(([a,b,winRate,matchCount], i) =>
    ({id:String(i), sourceNodeId:String(a), targetNodeId:String(b), visible:true, label:i % 2 ? reviewStrong : reviewMild, winRate, matchCount}));
  return {nodes, edges, showStats:true, showLabels:false, showTitle:true};
}
const render = (document, transparent = false) => renderToStaticMarkup(React.createElement(CorrelationArtwork,
  {document, title:'テスト用', images:[], transparent}));

test('review measurements remain readable above crossed arrows in the shared artwork, including transparent OBS', () => {
  const graph = diagram();
  for (const transparent of [true, false]) {
    const html = render(graph, transparent);
    assert.ok(html.indexOf('data-review-stats') > html.lastIndexOf('<polygon'));
    assert.match(html, /起点から見た実績/);
    const labels = [...html.matchAll(/data-review-stats="\d" x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]+)<\/text>/g)];
    assert.deepEqual(labels.map(m => m[3]), ['62.5% / 16戦', '100% / 5戦', '0% / 7戦', '実績なし']);
    assert.ok(Math.abs(labels[0][1]-labels[1][1]) > 155 || Math.abs(labels[0][2]-labels[1][2]) > 32);
    for (const [,x,y] of labels) {
      assert.ok(+x > 70 && +x < 1850 && +y > 144 && +y < 1070);
      assert.ok(!graph.nodes.some(n => +x > n.x-70 && +x < n.x+n.width+70 && +y > n.y-12 && +y < n.y+n.height+24));
    }
  }
});

test('review measurements respect visibility, missing data and the unchanged manual label format', () => {
  const graph = diagram();
  assert.doesNotMatch(render({...graph, showStats:false}), /data-review-stats|起点から見た実績|<text/);
  graph.edges[0].visible = false;
  graph.edges[1].winRate = graph.edges[1].matchCount = null;
  graph.edges[2].label = '手動';
  graph.edges[3].visible = false;
  const html = render({...graph, showLabels:true});
  assert.doesNotMatch(html, /data-review-stats|62\.5%|100%|実績なし|起点から見た実績/);
  assert.match(html, /手動<\/text>/);
  assert.match(html, /0% \/ 7戦<\/text>/);
});
