/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildDisplay, settingsFor, displayUrl, scopeList } = require('../src/lib/creator/live-output');
const { reviewSource } = require('../src/lib/creator/review-source');
const { imageUrl } = require('../src/lib/creator/model');
const { deckPortrait } = require('../src/lib/deck-portraits');

function edition() {
  const rows = [
    ['a', 1, 10], ['b', 1, 20], ['c', 2, 14], ['d', 3, 18], ['e', 5, 2], ['f', null, 3]
  ];
  const source = reviewSource({
    run_id: 'confirmed-run', as_of: '2026-12-27T15:20:00Z', published_at: '2026-12-29T04:00:00Z',
    payload: {
      snapshot: {
        environmentName: '確認用環境',
        decks: rows.map(([deckId, , encounterRate]) => ({
          deckId, encounterRate, className: 'エルフ', name: deckId === 'b' ? 'コンボエルフ' : 'テスト' + deckId
        })),
        pairs: [{ a:'a', b:'b', count:3, winRate:100 / 3 }]
      },
      evaluation: {
        decks: rows.map(([deckId, tier]) => ({ deckId, tier })),
        pairs: [{ a:'a', b:'b', rating:-2 }, { a:'c', b:'d', rating:1 }, { a:'e', b:'f', rating:0 }]
      }
    }
  });
  return { source };
}

const render = (kind, query = {}, data = edition()) => buildDisplay(data, kind, settingsFor(kind, query));

test('fixed OBS and preview URLs carry only supported presentation settings', () => {
  assert.deepEqual(scopeList('tier'), ['all', 'tier2', 'tier3']);
  assert.deepEqual(scopeList('correlation'), ['5', '8', '10', 'tier2', 'tier3', 'all']);
  for (const kind of ['tier', 'correlation']) {
    const defaults = settingsFor(kind);
    assert.equal(defaults.scope, kind === 'tier' ? 'all' : '8');
    assert.equal(displayUrl(kind, defaults), '/admin/obs/live/' + kind);
    assert.equal(displayUrl(kind, defaults, false), '/admin/creator?view=' + kind);
    assert.deepEqual(settingsFor(kind, {
      scope:['tier2','all'], strong:'true', names:['0'], stats:'false', title:'', transparent:'yes'
    }), defaults);
    const settings = settingsFor(kind, {
      scope:'tier3', strong:'1', names:'0', title:'0', stats:'0', transparent:'1',
      work:'old', review:'old', set:'old', environment:'old', runId:'old'
    });
    assert.equal(settings.strongOnly, kind === 'correlation');
    assert.equal(settings.showStats, kind === 'tier');
    assert.ok(settings.transparent && !settings.showTitle && !settings.showNames);
    for (const obs of [true, false]) {
      const href = displayUrl(kind, settings, obs);
      assert.doesNotMatch(href, /old|work=|review=|set=|environment=|runId=/);
      if (kind === 'tier') assert.doesNotMatch(href, /strong=|stats=/);
      const params = new URLSearchParams(href.split('?')[1]);
      assert.equal(params.get('view'), obs ? null : kind);
      assert.deepEqual(settingsFor(kind, Object.fromEntries(params)), settings);
    }
  }
  assert.equal(settingsFor('tier', { scope:'5' }).scope, 'all');
  assert.equal(settingsFor('correlation', { scope:'custom' }).scope, '8');
});

test('Tier uses the confirmed JST clock, keeps unranked decks separate and uses only site icons', () => {
  const { output, selected } = render('tier');
  assert.equal(output.title, '確認用環境　Tier表　2026/12/28 00:20 JST');
  assert.equal(selected, 6);
  assert.deepEqual(output.rows.map(row => [row.tier, ...row.imageIds]), [
    [1,'b','a'], [2,'c'], [3,'d'], [5,'e'], [null,'f']
  ]);
  assert.equal(imageUrl(output.images[0]), '/deck-icons/' + deckPortrait('コンボエルフ').card + '.webp');
  assert.equal(imageUrl(output.images[1]), '/classicon/' + encodeURIComponent('エルフ') + '.png');
  for (const kind of ['tier','correlation']) {
    const images = render(kind).output.images;
    assert.ok(images.every(image => image.id === image.archetype_id && !image.object_path));
    assert.ok(images.every(image => !imageUrl(image).startsWith('/admin/creator/images')));
    assert.deepEqual(['tier2','tier3'].map(scope => render(kind, { scope }).selected), [3,4]);
  }
  const limited = render('tier', { scope:'tier2', names:'0', title:'0' }).output;
  assert.deepEqual(limited.rows.map(row => row.tier), [1,2]);
  assert.ok(!limited.showTitle && !limited.showNames);
});

test('graph keeps both endpoints, hides isolates and preserves measured values when hiding labels', () => {
  const data = edition(), original = structuredClone(data);
  const draw = query => render('correlation', query, data);
  const result = draw();
  assert.equal(result.selected, 6);
  const { graph, images } = result.output;
  assert.equal(graph.title, '確認用環境　相関図　2026/12/28 00:20 JST');
  assert.ok(graph.showNames && graph.showTitle && graph.showStats);
  assert.deepEqual(images.map(i => i.id), ['b','d','c','a']);
  assert.deepEqual(graph.nodes.map(n => n.imageId), images.map(i => i.id));
  const deck = id => graph.nodes.find(n => n.id === id).imageId;
  assert.deepEqual(graph.edges.map(e => [deck(e.sourceNodeId),deck(e.targetNodeId),e.winRate,e.matchCount]),
    [['b','a',66.7,3], ['c','d',null,0]]);
  const hidden = draw({ title:'0', stats:'0', names:'0' }).output;
  for (const item of [hidden, hidden.graph]) assert.ok(!item.showTitle && !item.showNames && !item.showStats);
  assert.deepEqual(hidden.graph.edges, graph.edges);
  assert.deepEqual(draw({ strong:'1' }).output.images.map(i => i.id), ['b','a']);
  assert.deepEqual(draw({ scope:'tier2' }).output.images.map(i => i.id), ['b','a']);
  assert.deepEqual(draw(), result, 'server and browser produce identical identifiers and geometry');
  assert.equal(new Set([...graph.nodes, ...graph.edges].map(item => item.id)).size, 6);
  assert.deepEqual(data, original);
});

test('encounter limits apply before layout, break ties by deck ID and never reorder the source', () => {
  const decks = Array.from({ length:12 }, (_, i) => ({
    deckId:String(i+1).padStart(2,'0'), name:'テスト'+i, tier:2, card:null, className:'エルフ',
    encounterRate: i === 0 ? null : Math.floor(i / 2)
  })).reverse();
  const pairs = decks.slice(1).map(d => ({ a:'12', b:d.deckId, rating:1, count:0, winRate:null }));
  const data = { source:{ ...edition().source, decks, pairs } };
  const original = structuredClone(data);
  const ids = ['11','12','09','10','07','08','05','06','03','04','02','01'];
  for (const scope of ['5','8','10']) {
    const { selected, output } = render('correlation', { scope }, data);
    assert.equal(selected, Number(scope));
    assert.deepEqual(output.images.map(i => i.id), ids.slice(0, selected));
  }
  assert.equal(render('correlation', { scope:'all' }, data).output.images.length, 12);
  assert.deepEqual(data, original);
});

test('missing editions, empty selections, and no qualifying arrows never create blank artwork', () => {
  for (const kind of ['tier','correlation']) {
    const missing = render(kind, {}, { source:null, error:'未確定' });
    assert.deepEqual(missing, { output:null, selected:0, message:'未確定' });
    const empty = render(kind, {}, { source:{ ...edition().source, decks:[] } });
    assert.equal(empty.output, null);
    assert.equal(empty.selected, 0);
    assert.ok(empty.message);
  }
  const { source } = edition();
  source.pairs = source.pairs.filter(p => p.rating !== -2);
  const mildOnly = render('correlation', { strong:'1' }, { source });
  assert.equal(mildOnly.output, null);
  assert.equal(mildOnly.selected, 6);
  assert.match(mildOnly.message, /かなり有利/);
  assert.equal(render('correlation', { scope:'tier2' }, { source }).output, null);
});
