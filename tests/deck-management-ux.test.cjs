/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { SHADOWVERSE_CLASSES } = require('../src/lib/constants');
let inventory;
let decks = [], reads = 0, user = { id: 'member' }, writes = [], invalidations = [];
function mock(name, exports) {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
mock('../src/components/AppShell', { AppShell: ({ children }) => React.createElement('main', null, children) });
mock('../src/lib/member-decks-server', {
  getMemberDeckState: async () => inventory ?? { active: {}, builds: [], favorites: [] }
});
mock('../src/lib/data', { getActiveArchetypes: async () => { reads++; return decks; } });
mock('../src/lib/supabase/server', { createSupabaseServerClient: async () => ({
  auth: { getUser: async () => ({ data: { user } }) },
  from: table => ({ insert: async data => { writes.push({ table, data }); return { error: null }; } })
}) });
mock('next/cache', { revalidatePath: path => invalidations.push(path) });
mock('next/navigation', { redirect: path => { throw Error('redirect:' + path); } });
const Page = require('../src/app/decks/page').default;
const { DeckSuggestionForm } = require('../src/components/decks/DeckSuggestionForm');
const { createDeckSuggestion } = require('../src/app/actions');
const deck = (id, class_name, name = id) => ({ id, class_name, name });
const render = async rows => { decks = rows; return renderToStaticMarkup(await Page()); };

test('deck management: suggestion is above counted list, all disclosures closed and form action unchanged', async () => {
  reads = 0;
  const html = await render([deck('a', 'エルフ')]);
  assert.ok(html.indexOf('デッキ候補を申請') < html.indexOf('標準デッキ一覧'));
  assert.match(html, /標準デッキ一覧（1デッキ）/);
  assert.doesNotMatch(html, /<details[^>]*\bopen(?:=|\s|>)/);
  assert.equal(reads, 1);
  assert.equal(DeckSuggestionForm().props.action, createDeckSuggestion);
  for (const name of ['class_name', 'suggested_name', 'memo']) assert.match(html, new RegExp('name="' + name + '"'));
  assert.match(html, /required=""/);
  assert.match(html, /候補を申請/);
  for (const summary of html.matchAll(/<summary[^>]*>([\s\S]*?)<\/summary>/g)) assert.doesNotMatch(summary[1], /<button|<input|<a /);
});

test('deck management: canonical class order, visible labels/icons/counts, original deck order, no duplicates', async () => {
  const rows = [deck('z', 'ウィッチ'), deck('b', 'エルフ'), deck('a', 'ウィッチ'), ...SHADOWVERSE_CLASSES.filter(c => !['ウィッチ', 'エルフ'].includes(c)).map((c, i) => deck('other' + i, c))];
  const html = await render(rows);
  const labels = [...html.matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map(m => m[1]);
  assert.deepEqual(labels, SHADOWVERSE_CLASSES);
  assert.match(html, /2デッキ/);
  for (const c of SHADOWVERSE_CLASSES) assert.ok(decodeURIComponent(html).includes(encodeURIComponent(c)));
  const names = [...html.matchAll(/class="break-words text-sm font-semibold text-ink \[overflow-wrap:anywhere\]">(.*?)<\/div>/g)].map(m => m[1]);
  assert.deepEqual(names, SHADOWVERSE_CLASSES.flatMap(c => rows.filter(d => d.class_name === c).map(d => d.name)));
  assert.equal(new Set(names).size, rows.length);
});

test('deck management: zero decks retains guidance and proposal; empty classes absent; unknown/blank classes retained', async () => {
  const empty = await render([]);
  assert.match(empty, /標準デッキ一覧（0デッキ）/);
  assert.match(empty, /標準デッキがまだ登録されていません。/);
  assert.match(empty, /デッキ候補を申請/);
  assert.doesNotMatch(empty, /<h3/);
  const html = await render([deck('unknown1', '未来クラス'), deck('blank', ''), deck('known', 'ウィッチ'), deck('unknown2', '未来クラス')]);
  assert.deepEqual([...html.matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map(m => m[1]), ['ウィッチ', '未来クラス', 'クラス未設定']);
  assert.match(html, /標準デッキ一覧（4デッキ）/);
  assert.ok(html.indexOf('unknown1') < html.indexOf('unknown2'));
  assert.match(html, /blank/);
});

test('my decks: favorites, saved builds and past decks render without eagerly displaying recipes', async t => {
  t.after(() => { inventory = undefined; });
  const rows = [deck('a', 'エルフ', 'テンポエルフ'), deck('b', 'ウィッチ', '秘術ウィッチ'), deck('c', 'ロイヤル', '海賊ロイヤル')];
  inventory = { favorites: ['b'], inactiveDecks: [deck('old', 'エルフ', '旧エルフ')], active: { a: 'example' }, builds: [
    { id: 'example', name: '調整版', archetype_id: 'a', archived: false, has_image: true, cards: [{ id: 10134310, count: 2 }] }
  ] };
  const html = await render(rows);
  const mine = html.split('デッキ候補を申請')[0];
  assert.match(mine, /マイデッキ/);
  assert.match(mine, /テンポエルフ/);
  assert.match(mine, /使用中　調整版/);
  assert.match(mine, /秘術ウィッチ/);
  assert.match(mine, /過去のデッキ（1）/);
  assert.match(mine, /旧エルフ/);
  assert.doesNotMatch(mine, /海賊ロイヤル/);
  assert.doesNotMatch(html, /my-deck-image|10134310/);
  inventory = { favorites: [], active: {}, builds: [], unavailable: true };
  const fallback = await render(rows);
  assert.match(fallback, /マイデッキを読み込めません/);
  assert.match(fallback, /デッキ候補を申請/);
  assert.match(fallback, /標準デッキ一覧（3デッキ）/);
  assert.doesNotMatch(fallback, /aria-pressed|調整版/);
});

test('deck management: actual suggestion action preserves trimmed INSERT, member ID, pending status and invalidation', async () => {
  writes = []; invalidations = []; user = { id: 'member' };
  for (const memo of [' メモ ', '']) {
    const form = new FormData();
    for (const [k, v] of Object.entries({ class_name: ' ウィッチ ', suggested_name: ' 候補 ', memo })) form.set(k, v);
    await DeckSuggestionForm().props.action(form);
    assert.deepEqual(writes.at(-1), { table: 'deck_suggestions', data: { user_id: 'member', class_name: 'ウィッチ', suggested_name: '候補', memo: memo.trim() || null, status: 'pending' } });
  }
  assert.deepEqual(invalidations, ['/decks', '/decks']);
});

test('deck management: actual action refuses missing required values and unauthenticated submission', async () => {
  writes = []; invalidations = []; user = { id: 'member' };
  for (const values of [{}, { class_name: 'エルフ', suggested_name: ' ' }, { class_name: '', suggested_name: '候補' }]) {
    const form = new FormData();
    for (const [k, v] of Object.entries(values)) form.set(k, v);
    await createDeckSuggestion(form);
  }
  user = null;
  await assert.rejects(createDeckSuggestion(new FormData()), /redirect:\/login/);
  assert.deepEqual(writes, []); assert.deepEqual(invalidations, []);
});

test('editing sends only changed fields and carries the revision from the selected build', () => {
  const { buildEditForm } = require('../src/lib/member-decks');
  const cards = [{ id: 10134310, count: 2 }, { id: 10012110, count: 1 }];
  const original = { id: 'b', name: '初期', cards, has_image: true, revision: '7' };
  const rename = buildEditForm('a', original, '  新型 ', [...cards].reverse(), undefined);
  assert.deepEqual(Object.fromEntries(rename), { archetype_id: 'a', id: 'b', revision: '7', edited_name: '新型' });
  const clear = buildEditForm('a', original, '初期', [], null);
  assert.deepEqual(Object.fromEntries(clear), { archetype_id: 'a', id: 'b', revision: '7', cards: '[]', remove_image: '1' });
  const register = buildEditForm('a', undefined, '新規', [], undefined);
  assert.deepEqual(Object.fromEntries(register), { archetype_id: 'a', name: '新規', cards: '[]' });
});

test('concurrent recipe edits show the two versions and require an explicit choice before review', () => {
  const { BuildConflict } = require('../src/components/decks/BuildConflict');
  const cards = count => [{ id: 10012110, count }];
  const original = { id: 'example', name: '旧構築', revision: '7', cards: cards(1), has_image: true };
  const latest = { ...original, name: '別端末の構築', revision: '8', cards: cards(3) };
  const renderConflict = draft => renderToStaticMarkup(React.createElement(BuildConflict, {
    original, latest, name: '編集中の構築', cards: cards(2), photo: null, preview: '', ...draft
  }));
  const html = renderConflict({});
  assert.match(html, /別端末の構築/);
  assert.match(html, /編集中の構築/);
  assert.match(html, /× 3/);
  assert.match(html, /× 2/);
  assert.match(html, /my-deck-image\/example/);
  assert.equal((html.match(/type="radio"/g) ?? []).length, 6);
  assert.match(html, /<button[^>]*disabled/);
  assert.doesNotMatch(html, /type="submit"/);
  const renameOnly = renderConflict({ cards: original.cards, photo: undefined });
  assert.equal((renameOnly.match(/type="radio"/g) ?? []).length, 2);
  assert.doesNotMatch(renameOnly, /my-deck-image/);
});

test('all seven class alternatives are available after standards, without inflating their count or accepting duplicate suggestions', async () => {
  const { OTHER_DECK_NAMES, isOtherDeck } = require('../src/lib/other-decks');
  const { groupDecks, encounterShortcuts } = require('../src/components/DeckSelectDialog');
  assert.deepEqual(OTHER_DECK_NAMES, SHADOWVERSE_CLASSES.map(cls => 'その他' + cls));
  assert.equal(OTHER_DECK_NAMES.length, 7);
  for (const name of [null, undefined, 'その他', 'その他エルフ型', 'ウィッチその他']) assert.equal(isOtherDeck(name), false);
  const rows = SHADOWVERSE_CLASSES.flatMap(c => [
    deck('other' + c, c, 'その他' + c), deck('z' + c, c), deck('a' + c, c)
  ]);
  const html = await render(rows);
  assert.match(html, /標準デッキ一覧（14デッキ）/);
  assert.equal((html.match(/2デッキ ＋ その他/g) ?? []).length, 7);
  const formPattern = new RegExp('^(?:' + html.match(/pattern="([^"]+)"/)[1] + ')$', 'v');
  assert.ok(formPattern.test('新しいエルフ'));
  writes = []; user = { id: 'member' };
  for (const group of groupDecks(rows)) {
    const cls = group.className, name = 'その他' + cls;
    assert.equal(isOtherDeck(name), true);
    assert.deepEqual(group.decks.map(d => d.name), ['z' + cls, 'a' + cls, name]);
    assert.ok(html.includes(name + 'のお気に入り'));
    assert.equal(formPattern.test(' ' + name + ' '), false);
    const proposal = new FormData();
    proposal.set('class_name', cls);
    proposal.set('suggested_name', ' ' + name + ' ');
    await createDeckSuggestion(proposal);
    const ranked = encounterShortcuts(rows, [{ name, rate: 10 }, { name: 'a' + cls, rate: 5 }]);
    assert.deepEqual(ranked.map(r => r.rank), [2]);
  }
  assert.deepEqual(writes, []);
});
