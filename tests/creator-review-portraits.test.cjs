/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { saveReviewPortraits } = require('../src/lib/creator/review-portraits');
const { IMAGE_BUCKET, REVIEW_ICON_PREFIX } = require('../src/lib/creator/model');
const { deckPortrait } = require('../src/lib/deck-portraits');

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const deck = { id: id(1), name: 'コンボエルフ', class_name: 'エルフ' };
const entry = { deckId: deck.id, card: deckPortrait(deck.name).card };
const fallback = { id: id(2), name: '検証用', class_name: 'ロイヤル' };

function fixture(decks = [deck, fallback]) {
  const images = [], uploads = new Map(), pending = new Set();
  const client = {
    images, uploads, pending,
    from(table) {
      if (table === 'creator_storage_cleanup') return {
        insert(rows) { rows.forEach(i => pending.add(i.object_path)); return {}; },
        delete: () => ({ in: (_, paths) => paths.forEach(path => pending.delete(path)) })
      };
      assert.ok(['deck_archetypes', 'creator_images'].includes(table));
      return {
        select: () => ({ in(key, ids) {
          assert.equal(key, 'id');
          assert.ok(ids.length <= 30);
          const rows = table === 'deck_archetypes' ? decks : images;
          return { data: rows.filter(row => ids.includes(row.id)).reverse() };
        } }),
        upsert(rows, options) {
          assert.equal(table, 'creator_images');
          assert.deepEqual(options, { onConflict: 'id', ignoreDuplicates: true });
          const inserted = [];
          for (const row of rows) {
            assert.ok(uploads.has(row.object_path));
            const image = { ...row, revision: 1 };
            if (client.race) images.push({ ...image, object_path: id(99) + '.webp' });
            else { images.push(image); inserted.push(image); }
          }
          return { select: () => ({ data: inserted }) };
        }
      };
    },
    storage: { from(bucket) {
      assert.equal(bucket, IMAGE_BUCKET);
      return { upload(path, bytes, options) {
        assert.ok(pending.has(path));
        assert.equal(options.upsert, false);
        assert.equal(options.contentType, 'image/' + path.split('.')[1]);
        uploads.set(path, bytes);
        return { error: client.failUpload };
      } };
    } }
  };
  return client;
}

test('review icons use the site portrait, preserve a stale library entry and reuse only unmodified copies', async () => {
  const db = fixture();
  const old = { id: id(7), name: deck.name, archetype_id: deck.id, revision: 1 };
  db.images.push(Object.freeze(old));
  const requested = [entry, { deckId: fallback.id, card: null }];
  const [first, other] = await saveReviewPortraits(db, id(8), requested);
  assert.equal(first.name, REVIEW_ICON_PREFIX + deck.name);
  assert.equal(first.archetype_id, deck.id);
  assert.deepEqual(db.uploads.get(first.object_path), readFileSync('public/deck-icons/' + entry.card + '.webp'));
  assert.deepEqual(db.uploads.get(other.object_path), readFileSync('public/classicon/ロイヤル.png'));
  assert.equal(db.pending.size, 0);
  assert.deepEqual(await saveReviewPortraits(db, id(8), requested), [first, other]);
  assert.equal(db.uploads.size, 2);
  first.revision++;
  const [replacement] = await saveReviewPortraits(db, id(8), [entry]);
  assert.notEqual(replacement.id, first.id);
  assert.deepEqual(await saveReviewPortraits(db, id(8), requested), [replacement, other]);
  assert.equal(db.images.length, 4);
  assert.deepEqual(new Set(db.images), new Set([old, first, other, replacement]));
});

test('review icons reject invalid or outdated requests before staging any object', async () => {
  const db = fixture();
  for (const request of [null, [entry, entry], [null], [{ deckId: '../bad', card: null }], [{ ...entry, card: null }],
    [{ ...entry, card: 'unknown' }], [entry, { deckId: id(3), card: null }], [entry, { deckId: fallback.id, card: entry.card }]]) {
    await assert.rejects(() => saveReviewPortraits(db, id(8), request));
  }
  assert.equal(db.uploads.size + db.pending.size + db.images.length, 0);
});

test('failed uploads and simultaneous saves keep orphan cleanup reservations, with no duplicate rows', async () => {
  const db = fixture();
  db.failUpload = true;
  await assert.rejects(() => saveReviewPortraits(db, id(8), [entry]), /保存できません/);
  assert.equal(db.images.length, 0);
  assert.equal(db.pending.size, 1);
  db.failUpload = false;
  db.race = true;
  const [winner] = await saveReviewPortraits(db, id(8), [entry]);
  assert.equal(winner.object_path, id(99) + '.webp');
  assert.equal(db.pending.size, 2);
  assert.deepEqual(await saveReviewPortraits(db, id(8), [entry]), [winner]);
  assert.equal(db.images.length, 1);
});
