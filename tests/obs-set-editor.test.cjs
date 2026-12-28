/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { RankMultiSelect } = require('../src/components/RankMultiSelect');
const { obsOptions } = require('../src/lib/creator/obs-set');
require.extensions['.css'] = module => { module.exports = {}; };
const { ObsSetEditor } = require('../src/components/creator/ObsSetEditor');

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const page = (items = []) => ({ items, nextCursor: null });
function fixture(set = null) {
  const environments = [{ id: id(1), name: '検証環境', allow_match_input: true, created_at: '2026-12-24T01:00:00Z' }];
  const selection = set && { set, tier: { work: { document: { title: '別ページのTier表' } } } };
  return { environments, initial: { sets: page(set ? [set] : []), tiers: page(), correlations: page(), selection } };
}

test('new OBS sets explain missing choices and do not offer an unsaved URL', () => {
  const html = renderToStaticMarkup(React.createElement(ObsSetEditor, fixture()));
  assert.match(html, /Tier表・相関図を選択してください/);
  assert.match(html, /<button[^>]*disabled=""[^>]*aria-describedby="obs-save-problem"/);
  assert.doesNotMatch(html, /OBS URLをコピー|OBS表示を開く|セットを削除/);
});

test('OBS saves selected ranks, period, display order and revision, keeping output tied to the saved set', async t => {
  const set = { ...obsOptions(), id: id(3), name: '検証用', revision: 4, updated_at: '2026-12-24T01:00:00Z',
    environment_id: id(1), tier_work_id: id(2), correlation_id: null };
  const props = fixture(set);
  const html = renderToStaticMarkup(React.createElement(ObsSetEditor, props));
  assert.match(html, /別ページのTier表（選択中）/);
  for (const value of ['24h', '3d', '7d', '30d', 'all']) assert.ok(html.includes('value="' + value + '"'));

  // Re-render the editor after handlers without a DOM. Never send these synthetic settings to a server.
  const state = [], writes = [];
  let cursor;
  t.mock.method(React, 'useState', initial => {
    const i = cursor++;
    if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial;
    return [state[i], next => { state[i] = typeof next === 'function' ? next(state[i]) : next; }];
  });
  t.mock.method(React, 'useRef', value => ({ current: value }));
  t.mock.method(React, 'useEffect', () => {});
  globalThis.window = { history: { replaceState() {} } };
  t.after(() => { delete globalThis.window; });
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    if (path === '/admin/creator/api?kind=obs-sets') return Response.json(page());
    assert.equal(path, '/admin/creator/api');
    assert.equal(options.method, 'POST');
    const body = JSON.parse(options.body);
    writes.push(body);
    return Response.json({ set: { ...set, ...body.values, revision: set.revision + 1 } });
  });
  const nodes = tree => Array.isArray(tree) ? tree.flatMap(nodes)
    : React.isValidElement(tree) ? [tree, ...nodes(tree.props.children)] : [];
  function find(type, label) {
    cursor = 0;
    const match = nodes(ObsSetEditor(props)).find(node => node.type === type && (!label ||
      node.props['aria-label'] === label || React.Children.toArray(node.props.children).includes(label)));
    assert.ok(match, label);
    return match.props;
  }
  const ranks = ['master:sapphire', 'grandmaster:epic'];
  find(RankMultiSelect).onApply(ranks);
  find('select', '期間').onChange({ target: { value: '30d' } });
  find('button', 'Tier表を上へ').onClick();
  nodes(find('label', '個別表示').children)[0].props.onChange();
  const base = '/admin/obs/composition/' + set.id;
  assert.equal(find('a', 'OBS表示を開く').href, base);
  assert.equal(writes.length, 0);
  find('button', 'セットを保存').onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(writes, [{ action: 'save-obs-set', id: set.id, revision: 4, values: {
    ...obsOptions(), name: set.name, environment_id: id(1), tier_work_id: id(2), correlation_id: null,
    environment_ranks: ranks, environment_period: '30d', display_mode: 'individual', content_order: ['tier', 'environment', 'correlation']
  } }]);
  assert.equal(find('a', 'OBS表示を開く').href, base + '?view=tier');
  find('select', 'OBSの表示対象').onChange({ target: { value: 'environment' } });
  nodes(find('label', 'OBSの背景を透明にする').children)[0].props.onChange({ target: { checked: true } });
  assert.equal(find('a', 'OBS表示を開く').href, base + '?transparent=1&view=environment');
  assert.equal(writes.length, 1);
});
