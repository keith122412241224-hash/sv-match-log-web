/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { reviewSource } = require('../src/lib/creator/review-source');
const { selectedDecks, createReviewDraft, resolveReviewImages } = require('../src/lib/creator/review-import');
const { deckPortrait } = require('../src/lib/deck-portraits');
const { imageUrl, parseTierDocument } = require('../src/lib/creator/model');
const { parseCorrelation } = require('../src/lib/creator/correlation');

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const current = '45ac59ea-037c-4b2f-8334-9bdd3839f4c3';
const legacy = '5fa97cd2-2607-4d66-bfb2-d8db0cd85914';
const all = { filter: 'all', selected: [], strongOnly: false };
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
  const { document, images } = createReviewDraft(source, { ...all, filter: 'topTiers' }, 'tier');
  assert.equal(document.title, '合成環境　Tier表（2026/12/28）');
  assert.deepEqual(document.rows.map(r => r.name), ['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4', 'Tier 5']);
  const byId = new Map(images.map(i => [i.id, i]));
  assert.deepEqual(document.rows.map(r => r.imageIds.map(key => byId.get(key).archetype_id)),
    [[id(2), id(1)], [current], [], [], [id(4), id(3)]]);
  assert.equal(imageUrl(images[0]), '/deck-icons/' + deckPortrait('リアニメイトナイトメア').card + '.webp');
  assert.equal(imageUrl(images.at(-1)), '/classicon/' + encodeURIComponent('エルフ') + '.png');
  assert.deepEqual(parseTierDocument(document), document);
});

test('encounter presets resolve ties by deck ID and preserve the input for all, top-tier and custom selection', () => {
  const decks = Array.from({ length: 12 }, (_, i) => ({
    deckId: id(i + 1), name: '選択' + i, encounterRate: i === 0 ? null : Math.floor(i / 2),
    tier: i < 2 ? i + 1 : null, card: null, className: 'エルフ'
  })).reverse();
  const source = { ...reviewSource(edition()), decks, pairs: [] };
  const order = [11, 12, 9, 10, 7, 8, 5, 6, 3, 4, 2, 1].map(id);
  for (const filter of ['5', '8', '10']) {
    const options = { ...all, filter };
    assert.deepEqual(deckIds(selectedDecks(source, options)), order.slice(0, Number(filter)));
    assert.deepEqual(createReviewDraft(source, options, 'correlation').images.map(i => i.archetype_id),
      order.slice(0, Number(filter)));
  }
  assert.deepEqual(deckIds(selectedDecks(source, all)), Array.from({length: 12}, (_, i) => id(12 - i)));
  assert.deepEqual(deckIds(selectedDecks(source, { ...all, filter: 'topTiers' })), [id(2), id(1)]);
  const custom = { ...all, filter: 'custom', selected: [id(1), id(8), id(8), id(97)] };
  assert.deepEqual(deckIds(selectedDecks(source, custom)), [id(8), id(1)]);
});

test('graphs keep only selected judgments, with stronger edges directed by the rating even against the measured rate', () => {
  const source = reviewSource(edition());
  const draw = options => createReviewDraft(source, { ...all, ...options }, 'correlation');
  const { document, images } = draw({ filter: 'topTiers', strongOnly: true });
  assert.equal(document.title, '合成環境　相関図（2026/12/28）');
  assert.equal(document.edges.length, 1);
  const deck = nodeId => images.find(i => document.nodes.find(n => n.id === nodeId).imageId === i.id).archetype_id;
  const edge = document.edges[0];
  assert.deepEqual([deck(edge.sourceNodeId), deck(edge.targetNodeId), edge.winRate, edge.matchCount],
    [id(2), id(1), 10, 100]);
  assert.equal(draw({}).document.edges.length, 2);
  assert.equal(draw({ filter: 'custom', selected: [current, id(1)] }).document.edges.length, 0);
  assert.throws(() => draw({ filter: 'custom', selected: [id(1)] }), /不足/);
  assert.throws(() => createReviewDraft({ ...source, decks: [] }, all, 'tier'), /不足/);
});

test('saving maps only used draft portraits by deck, preserving manual images, node IDs and arrow references', async () => {
  const draft = createReviewDraft(reviewSource(edition()), all, 'correlation');
  const [first, second, removed] = draft.images;
  const manual = { id: id(60), archetype_id: first.archetype_id, name: '手動画像', revision: 2 };
  const saved = [first, second].map((i, index) => ({ id: id(70 + index), archetype_id: i.archetype_id, revision: 1 }));
  const used = [first.id, second.id, manual.id, second.id];
  const resolved = await resolveReviewImages([...draft.images, manual], used, async data => {
    assert.deepEqual(data, {
      action: 'save-review-portraits',
      portraits: [first, second].map(i => ({ deckId: i.archetype_id, card: i.reviewIcon.card }))
    });
    return { images: [...saved].reverse() };
  });
  assert.ok(resolved.replaced);
  assert.deepEqual(resolved.images, [...saved, manual]);
  assert.deepEqual(used.map(resolved.id), [id(70), id(71), manual.id, id(71)]);
  assert.equal(resolved.id(removed.id), removed.id);
  assert.equal(imageUrl(manual), '/admin/creator/images/' + manual.id + '?v=2&variant=trimmed');
  const doc = parseCorrelation(draft.document);
  doc.nodes = doc.nodes.slice(0, 2).map(n => ({ ...n, imageId: resolved.id(n.imageId) }));
  doc.edges = doc.edges.filter(e => doc.nodes.some(n => n.id === e.targetNodeId));
  assert.deepEqual(parseCorrelation(doc).edges, [draft.document.edges[0]]);
  assert.deepEqual(doc.nodes.map(n => n.imageId), [id(70), id(71)]);
  const again = await resolveReviewImages(resolved.images, used.map(resolved.id), assert.fail);
  assert.equal(again.replaced, false);
  assert.deepEqual(again.images, resolved.images);
});

test('missing portrait responses stop the save and leave the draft available for retry', async () => {
  const draft = createReviewDraft(reviewSource(edition()), all, 'tier');
  const before = structuredClone(draft);
  const used = draft.document.rows.flatMap(r => r.imageIds);
  await assert.rejects(resolveReviewImages(draft.images, used, async () => ({ images: [] })), /登録できません/);
  assert.deepEqual(draft, before);
});

test('a measurement stored in the opposite direction is converted to the source deck exactly once', () => {
  const data = edition();
  data.payload.snapshot.pairs = [{a:id(2),b:id(1),count:16,winRate:62.5}];
  const source=reviewSource(data);
  assert.equal(source.pairs[0].winRate,37.5);
  const {document} = createReviewDraft(source,all,'correlation');
  assert.deepEqual(document.edges.map(e => [e.winRate,e.matchCount]),[[62.5,16],[null,0]]);
});
