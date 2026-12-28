/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { reviewSource } = require('../src/lib/creator/review-source');
const { buildDisplay, settingsFor } = require('../src/lib/creator/live-output');
const { deckPortrait } = require('../src/lib/deck-portraits');
const { imageUrl } = require('../src/lib/creator/model');

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const current = '45ac59ea-037c-4b2f-8334-9bdd3839f4c3';
const legacy = '5fa97cd2-2607-4d66-bfb2-d8db0cd85914';
const live = (source, kind, query = {}) => buildDisplay({source}, kind, settingsFor(kind, query)).output;
const deckIds = decks => decks.map(d => d.deckId);

function edition() {
  const entries = [
    [id(1), 'コンボエルフ', 'エルフ', 1, 7],
    [id(2), 'リアニメイトナイトメア', 'ナイトメア', 1, 18],
    [id(3), '新デッキ', 'エルフ', null, 8],
    [id(4), '秘術ウィッチ', 'ウィッチ', 5, 1],
    [current, '連携ロイヤル', 'ロイヤル', 2, 4],
    [legacy, '連携ロイヤル', 'ロイヤル', null, 2]
  ];
  return {
    run_id: id(90), as_of: '2026-12-27T15:20:00Z', published_at: '2026-12-29T00:00:00Z',
    payload: {
      snapshot: {
        environmentName: '合成環境',
        decks: entries.map(([deckId, name, className, , encounterRate]) =>
          ({ deckId, name, className, encounterRate, dataTier: 4, winRate: 91 })),
        pairs: [{ a: id(1), b: id(2), winRate: 90, count: 100 }]
      },
      evaluation: {
        decks: entries.map(([deckId, , , tier]) => ({ deckId, tier, reason: '評価理由' })),
        pairs: [
          { a: id(1), b: id(2), rating: -2, reason: '判定理由' },
          { a: id(2), b: current, rating: 1 },
          { a: id(1), b: legacy, rating: 2 }
        ]
      }
    }
  };
}

test('one edition supplies ratings and matchup figures without notes or individual records', () => {
  const input = edition();
  const before = structuredClone(input);
  const source = reviewSource(input);
  assert.deepEqual(Object.keys(source).sort(), ['asOf', 'decks', 'environmentName', 'pairs', 'runId']);
  assert.equal(source.runId, input.run_id);
  assert.equal(source.asOf, input.as_of);
  assert.deepEqual(deckIds(source.decks), [id(2), id(1), current, id(4), id(3)]);
  assert.deepEqual(source.decks[0], {
    deckId: id(2), name: 'リアニメイトナイトメア', className: 'ナイトメア',
    tier: 1, encounterRate: 18, card: deckPortrait('リアニメイトナイトメア').card
  });
  assert.deepEqual(source.pairs, [
    { a: id(1), b: id(2), rating: -2, count: 100, winRate: 90 },
    { a: id(2), b: current, rating: 1, count: 0, winRate: null }
  ]);
  assert.deepEqual(input, before);
  // Suppression is limited to an unrated former ID with the same name and class.
  input.payload.evaluation.decks.at(-1).tier = 4;
  assert.ok(deckIds(reviewSource(input).decks).includes(legacy));
});

test('Tier preview uses all decks, the JST evaluation date and current site icons, including a class fallback', () => {
  const source = reviewSource(edition());
  const { title, rows, images } = live(source, 'tier');
  assert.equal(title, '合成環境　Tier表　2026/12/28 00:20 JST');
  assert.deepEqual(rows.map(r => r.tier), [1,2,5,null]);
  assert.deepEqual(rows.map(r => r.imageIds), [[id(2), id(1)], [current], [id(4)], [id(3)]]);
  assert.equal(imageUrl(images[0]), '/deck-icons/' + deckPortrait('リアニメイトナイトメア').card + '.webp');
  assert.equal(imageUrl(images.at(-1)), '/classicon/' + encodeURIComponent('エルフ') + '.png');
  assert.ok(images.every(image => image.id === image.archetype_id));
});

test('graphs keep only selected judgments, with stronger edges directed by the rating even against the measured rate', () => {
  const source = reviewSource(edition());
  const { graph: document, images } = live(source, 'correlation', { scope: 'tier2', strong: '1' });
  assert.equal(document.title, '合成環境　相関図　2026/12/28 00:20 JST');
  assert.equal(document.edges.length, 1);
  const deck = nodeId => images.find(i => document.nodes.find(n => n.id === nodeId).imageId === i.id).archetype_id;
  const edge = document.edges[0];
  assert.deepEqual([deck(edge.sourceNodeId), deck(edge.targetNodeId), edge.winRate, edge.matchCount],
    [id(2), id(1), 10, 100]);
  assert.equal(live(source, 'correlation').graph.edges.length, 2);
  assert.equal(live({...source, decks: []}, 'tier'), null);
});

test('a measurement stored in the opposite direction is converted to the source deck exactly once', () => {
  const data = edition();
  data.payload.snapshot.pairs = [{a:id(2),b:id(1),count:16,winRate:62.5}];
  const source=reviewSource(data);
  assert.equal(source.pairs[0].winRate,37.5);
  const {graph:document} = live(source,'correlation');
  assert.deepEqual(document.edges.map(e => [e.winRate,e.matchCount]),[[62.5,16],[null,0]]);
});
