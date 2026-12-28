/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { LiveArtwork } = require('../src/components/creator/LiveArtwork');
const { settingsFor, buildDisplay } = require('../src/lib/creator/live-output');

function fixture(count, kind, query = {}) {
  const decks = Array.from({length:count}, (_,i) => ({
    deckId:String(i), name:i ? 'デッキ' + i : 'コンボエルフ', className:'エルフ', card:i ? null : 10714110,
    tier:i === count-1 ? null : i%4+1, encounterRate:100 - i
  }));
  const pairs = decks.flatMap(({deckId:a},i) => decks.slice(i+1).map(({deckId:b},j) => ({
    a,b, rating: j === 0 ? 1 : (+b*3+i*2) % (count>10 ? 8 : 4) === 0 ? -2 : 0,
    winRate:62.5, count:16
  })));
  const source = { environmentName:'テスト環境', asOf:'2026-12-27T15:20:00Z', decks, pairs };
  return buildDisplay({source}, kind, settingsFor(kind, {scope:'all', ...query})).output;
}
const render = (output, transparent=false) =>
  renderToStaticMarkup(React.createElement(LiveArtwork,{output,transparent}));

test('automatic PNG and OBS share a branded 1920×1080 artwork and local portraits', () => {
  for (const kind of ['tier','correlation']) {
    const html = render(fixture(8,kind));
    assert.ok(html.includes('data-'+kind+'-artwork'));
    assert.match(html, /width:1920px;height:1080px/);
    assert.match(html, /テスト環境.*2026\/12\/28 00:20 JST/);
    assert.match(html, /SV Match Log/);
    assert.match(html, /src="\/icon\/sv-match-log-icon.png"/);
    assert.match(html, /src="\/deck-icons\/10714110.webp"/);
    assert.match(html, /src="\/classicon\//);
    assert.doesNotMatch(html, /\/admin\/creator\/images|data-image-missing/);
    assert.equal(html.match(/data-live-name/g).length,8);
    const hidden = render(fixture(8,kind,{ title:'0', names:'0', stats:'0' }),true);
    assert.match(hidden, /background:transparent/);
    assert.match(hidden, /SV Match Log/);
    assert.doesNotMatch(hidden, /テスト環境|data-live-name|data-review-stats|起点から見た実績/);
    assert.equal(hidden.match(/data-review-icon/g).length,8);
  }
});

test('automatic Tier rows omit empty ranks, separate pending decks and adapt to larger groups', () => {
  const small = render(fixture(5,'tier')), all = render(fixture(24,'tier'));
  assert.match(all, /評価保留/);
  assert.doesNotMatch(all, /Tier 5/);
  assert.equal(all.match(/data-review-icon/g).length,24);
  const size = markup => Number(markup.match(/<img alt="コンボエルフ"[^>]+width="(\d+)"/)[1]);
  assert.ok(size(small) > 0);
  const crowded = fixture(24,'tier');
  crowded.rows = [{tier:1,imageIds:crowded.images.map(i=>i.id)}];
  const reduced = {...crowded, rows:[{tier:1,imageIds:['0','1']}]};
  assert.ok(size(render(reduced)) > size(render(crowded)));
});

test('automatic 5, 8, 10 and 24-deck graphs keep all sample measurements clear of icons and each other', () => {
  for (const count of [5,8,10,24]) {
    const output = fixture(count,'correlation');
    const html = render(output);
    const boxes = [...output.graph.nodes];
    const labels = [...html.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)];
    assert.equal(labels.length,output.graph.edges.length);
    assert.equal(html.match(/data-review-stats/g).length,labels.length);
    for (const [,left,top,w,h] of labels) {
      const x = +left, y = +top, width = +w, height = +h;
      assert.ok(x>=0 && y>=146 && x+width<=1920 && y+height<=1080);
      for (const b of boxes) {
        assert.ok(x+width<=b.x || y+height<=b.y || b.x+b.width<=x || b.y+b.height<=y);
      }
      boxes.push({x,y,width,height});
    }
  }
});
