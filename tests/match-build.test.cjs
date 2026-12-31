/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { matchBuildChoice, matchBuildLabel } = require('../src/lib/match-build');
const { matchesRequest } = require('../src/lib/match-request');
const { EMPTY_RANK } = require('../src/lib/match-rank');
const { readMatchSubmission, submissionForm, submitMatchSubmission } = require('../src/lib/match-submission');
const navigation = require.resolve('next/navigation');
require.cache[navigation] = { id: navigation, loaded: true, filename: navigation, exports: { useRouter: () => ({}) } };

const memberDecks = {
  favorites: ['b'],
  active: { a: 'a2', b: 'b1' },
  builds: [
    { id: 'a1', archetype_id: 'a', archived: false, name: '基本構築' },
    { id: 'a2', archetype_id: 'a', archived: false, name: 'アリス採用型' },
    { id: 'a3', archetype_id: 'a', archived: true, name: '旧構築' },
    { id: 'b1', archetype_id: 'b', archived: false, name: '別デッキの構築' }
  ]
};
const archetypes = ['a', 'b', 'c'].map(id => ({ id, name: 'デッキ' + id, class_name: 'エルフ', is_active: true }));
const original = { ...EMPTY_RANK, environment_id: 'env', my_archetype_id: 'a', opponent_archetype_id: 'b',
  my_deck_id: 'x', opponent_deck_id: 'y', turn_order: 'second', result: 'lose', my_build_id: 'a1' };

test('new matches use the deck-specific choice, including an explicit opt-out, with no opponent build', () => {
  assert.equal(matchBuildChoice(memberDecks, 'a').value, 'a2');
  assert.equal(matchBuildChoice(memberDecks, 'b').value, 'b1');
  assert.equal(matchBuildChoice(memberDecks, 'a', '').value, '');
  assert.equal(matchBuildChoice(memberDecks, 'a', 'a1').value, 'a1');
  assert.equal(matchBuildChoice(memberDecks, 'b', 'a1').value, '');
  assert.equal(matchBuildChoice(memberDecks, 'c').options.length, 0);
  assert.deepEqual(matchBuildChoice(memberDecks, 'a').options.map(b => b.id), ['a1', 'a2']);
  assert.equal(matchBuildLabel(memberDecks, 'a2'), '（アリス採用型）');
  assert.equal(matchBuildLabel(memberDecks, null), '');
});

test('historical edits retain the original build, including inactive and unspecified builds', () => {
  const edit = (my_build_id, draft, deck = 'a') => matchBuildChoice(memberDecks, deck, draft, { ...original, my_build_id });
  assert.equal(edit(null).value, '');
  assert.equal(edit('a1').value, 'a1');
  assert.equal(edit('a3').value, 'a3');
  assert.equal(edit('a1', '', 'a').value, '');
  assert.equal(edit('a1', undefined, 'b').value, '');
  assert.equal(edit('a1', 'b1', 'b').value, 'b1');
  assert.equal(edit('unavailable').missing, true);
});

test('match entry renders a single build selector for a configured member deck only', () => {
  const { QuickMatchForm } = require('../src/components/matches/QuickMatchForm');
  const render = props => renderToStaticMarkup(React.createElement(QuickMatchForm, {
    decks: [], archetypes, environments: [{ id: 'env', name: '環境', allow_match_input: true }],
    userId: 'user', memberDecks, onBuildCreated() {}, ...props
  }));
  const html = render({});
  assert.equal((html.match(/name="my_build_id"/g) ?? []).length, 1);
  assert.match(html, /option value="a2" selected/);
  assert.match(html, /新しい構築を登録/);
  assert.doesNotMatch(html, /旧構築|別デッキの構築|opponent_build_id/);
  assert.match(render({ defaultDeckId: 'b' }), /option value="b1" selected/);
  assert.match(render({ initialMatch: { ...original, my_build_id: 'a3' } }), /option value="a3" selected/);
  assert.match(render({ initialMatch: { ...original, my_build_id: null } }), /option value="" selected/);
  assert.doesNotMatch(render({ initialMatch: original }), /新しい構築を登録/);
  for (const props of [{ guest: true }, { defaultDeckId: 'c' }, { memberDecks: undefined }]) {
    assert.doesNotMatch(render(props), /my_build_id|新しい構築を登録|構築指定なし/);
  }
  const unavailable = render({ memberDecks: { ...memberDecks, unavailable: true } });
  assert.match(unavailable, /構築指定なし/);
  assert.doesNotMatch(unavailable, /my_build_id/);
});

test('a changed build cannot replay a different request or hijack a pending submission', async t => {
  const session = new Map();
  global.window = { dispatchEvent() {} };
  global.sessionStorage = { getItem: k => session.get(k) ?? null, setItem: (k,v) => session.set(k,v), removeItem: k => session.delete(k) };
  t.after(() => { delete global.window; delete global.sessionStorage; });
  const form = new FormData();
  for (const [key,value] of Object.entries(original)) if (value) form.set(key, value);
  assert.equal(matchesRequest(original, form, EMPTY_RANK), true);
  await submitMatchSubmission('user', form, async () => ({ ok: false }));
  const pending = readMatchSubmission('user');
  form.set('my_build_id', 'a2');
  assert.equal(matchesRequest(original, form, EMPTY_RANK), false);
  await assert.rejects(submitMatchSubmission('user', form, async () => assert.fail('wrong build sent')), /未確認/);
  await submitMatchSubmission('user', submissionForm(pending), async request => {
    assert.equal(request.get('my_build_id'), 'a1');
    assert.equal(request.get('request_id'), pending.id);
    return { ok: true };
  });
  for (const id of [null, '']) {
    if (id === null) form.delete('my_build_id');
    else form.set('my_build_id', id);
    assert.equal(matchesRequest({ ...original, my_build_id: null }, form, EMPTY_RANK), true);
    assert.equal(matchesRequest(original, form, EMPTY_RANK), false);
    await submitMatchSubmission('user', form, async () => ({ ok: false }));
    const saved = readMatchSubmission('user');
    await submitMatchSubmission('user', submissionForm(saved), async request => {
      assert.equal(request.get('my_build_id'), id);
      return { ok: true };
    });
  }
});

test('Other decks accept a first optional build on entry and retain both choices when edited', () => {
  const { QuickMatchForm } = require('../src/components/matches/QuickMatchForm');
  const render = extra => renderToStaticMarkup(React.createElement(QuickMatchForm, {
    decks: [], archetypes: [...archetypes, {id: 'other', name: 'その他ウィッチ', class_name: 'ウィッチ', is_active: true}],
    environments: [{ id: 'env', name: '環境', allow_match_input: true }], defaultDeckId: 'other',
    memberDecks, onBuildCreated() {}, ...extra
  }));
  const html = render({});
  assert.match(html, /その他ウィッチ/);
  assert.match(html, /option value="" selected/);
  assert.match(html, /新しい構築を登録/);
  assert.doesNotMatch(html, /option value="(?:a1|a2|b1)"/);
  assert.doesNotMatch(render({ guest: true }), /my_build_id|構築指定なし|新しい構築を登録/);
  const history = render({ initialMatch: { ...original, my_archetype_id: 'other', my_build_id: null, opponent_archetype_id: 'other' } });
  assert.match(history, /name="my_archetype_id"[^>]*value="other"/);
  assert.match(history, /name="opponent_archetype_id"[^>]*value="other"/);
  assert.doesNotMatch(history, /新しい構築を登録/);
});
