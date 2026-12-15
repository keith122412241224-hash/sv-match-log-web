/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { EditorialWorkspace } = require('../src/components/environment-review/EditorialWorkspace');

test('a new article has no required weekly release, no injected charts and no publish control', () => {
  const html = renderToStaticMarkup(React.createElement(EditorialWorkspace, { sources: [] }));
  for (const label of ['新規作成', 'タイトル', '概要', 'サムネイル', '見出し', '本文', '画像', 'YouTube', '集計・Tier表', 'プレビュー']) {
    assert.ok(html.includes(label), label);
  }
  assert.doesNotMatch(html, /勝率 TOP5|遭遇率 TOP5|確認して一般公開|<iframe/);
});

test('editor normalizes video URLs, preserves edits and only publishes confirmed saved revisions', async t => {
  // Exercise the actual editor handlers with local state and synthetic server replies.
  const slots = [], effects = [], calls = [];
  let slot, confirm = false, server;
  const oldWindow = global.window;
  global.window = { confirm: () => confirm };
  t.after(() => { if (oldWindow === undefined) delete global.window; else global.window = oldWindow; });
  t.mock.method(React, 'useEffect', fn => { effects.push(fn); });
  t.mock.method(React, 'useRef', value => (slots[slot++] ??= {current: value}));
  t.mock.method(React, 'useState', initial => {
    const index = slot++;
    if (!(index in slots)) slots[index] = initial;
    return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
  });
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url, '/admin/editorial/api');
    const request = JSON.parse(options.body);
    calls.push(request);
    if (request.action === 'save') server = { draft: request.content, slug: 'article-test', active: false, revision: 1 };
    if (request.action === 'publish') server = { ...server, active: true, revision: 2 };
    return Response.json({data: request.action === 'list' ? [] : server});
  });
  const collect = node => Array.isArray(node) ? node.flatMap(collect) : React.isValidElement(node)
    ? [node, ...collect(node.props.children)] : [];
  const label = node => Array.isArray(node) ? node.map(label).join('') : React.isValidElement(node)
    ? label(node.props.children) : node ?? '';
  function render() {
    slot = 0;
    return collect(EditorialWorkspace({ sources: [] }));
  }
  const button = text => render().find(n => n.type === 'button' && label(n) === text).props;
  const click = async text => {
    const control = button(text);
    assert.ok(!control.disabled, text);
    control.onClick();
    await new Promise(resolve => setImmediate(resolve));
  };
  const fill = (maxLength, value) => render().find(n => n.props.maxLength === maxLength)
    .props.onChange({target: {value}});
  render();
  effects[0]();
  await new Promise(resolve => setImmediate(resolve));
  fill(120, '特別編');
  fill(300, '動画の紹介');
  await click('YouTubeを追加');
  const updateVideo = id => render().find(n => n.props.block?.type === 'youtube').props.update({type: 'youtube', id});
  updateVideo('https://example.org/video');
  await click('下書き保存');
  assert.deepEqual(calls.map(c => c.action), ['list']);
  updateVideo('https://youtu.be/-3LUwCS04VQ?t=56');
  await click('新規作成');
  await click('プレビュー');
  assert.equal(button('確認して一般公開').disabled, true);
  await click('下書き保存');
  assert.deepEqual(calls.at(-1).content.blocks, [{type: 'youtube', id: '-3LUwCS04VQ'}]);
  assert.ok(!render().some(n => label(n) === '確認して一般公開'));
  await click('プレビュー');
  await click('確認して一般公開');
  assert.equal(calls.length, 2);
  confirm = true;
  await click('確認して一般公開');
  assert.deepEqual(calls.at(-1), {action:'publish', slug:'article-test', revision:1, confirmed:true});
  await click('プレビュー');
  await click('公開を停止');
  assert.deepEqual(calls.at(-1), {action:'stop', slug:'article-test', revision:2, confirmed:true});
});
