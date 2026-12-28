/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { AdminArchetypeTable } = require('../src/components/admin/AdminArchetypeTable');
const { AdminEnvironmentTable } = require('../src/components/admin/AdminEnvironmentTable');
const { useBatchUpdate } = require('../src/components/admin/BatchUpdate');
const { batchResult } = require('../src/lib/admin-batch');

const environments = Array.from({ length: 19 }, (_, i) => ({
  id: String(i + 1), name: `環境${i + 1}`, allow_match_input: true,
  start_date: null, match_input_start_at: null, match_input_end_at: null, dashboard_end_at: null
}));
const decks = environments.map(({ id }, index) => ({
  id, name: `デッキ${id}`, class_name: 'エルフ', is_active: true, sort_order: index
}));

for (const [kind, component, props] of [
  ['environment', AdminEnvironmentTable, { environments, serverNow: Date.UTC(2026, 11, 28) }],
  ['archetype', AdminArchetypeTable, { archetypes: decks }]
]) {
  test(`${kind} shows eight editors but keeps every ID and baseline in the form`, () => {
    const html = renderToStaticMarkup(React.createElement(component, props));
    const rows = html.match(/<section\b[^>]*data-batch-id="[^"]+"[^>]*>/g);
    assert.equal(rows.length, 19);
    assert.equal(rows.filter(tag => !tag.includes(' hidden=')).length, 8);
    assert.equal((html.match(/name="baseline_/g) || []).length, 19);
    assert.equal((html.match(new RegExp(`name="${kind}_ids"`, 'g')) || []).length, 19);
    assert.match(html, /1〜8件目 \/ 19件/);
  });
}

// Run the real hook without a DOM. Keep state across renders and run its mount
// effect so the submit guard becomes ready without relying on hook slot numbers.
function mountEditor(t) {
  const slots = [];
  let index, mount;
  t.mock.method(React, 'useState', initial => {
    const key = index++;
    if (!(key in slots)) slots[key] = initial;
    return [slots[key], next => { slots[key] = typeof next === 'function' ? next(slots[key]) : next; }];
  });
  t.mock.method(React, 'useRef', initial => slots[index++] ??= { current: initial });
  t.mock.method(React, 'useEffect', effect => { mount = effect; });
  const platform = {
    window: new EventTarget(), document: new EventTarget(), requestAnimationFrame: () => 0,
    Element: class {
      constructor(id) { this.dataset = { batchId: id }; }
      closest() { return this; }
    },
    FormData: class extends FormData {
      constructor(form = []) { super(); for (const [key, value] of form) this.append(key, value); }
    }
  };
  const original = Object.fromEntries(Object.keys(platform).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, platform);
  function Harness() { index = 0; return useBatchUpdate('environment', environments); }
  Harness();
  const unmount = mount();
  t.after(() => {
    unmount();
    for (const key of Object.keys(platform)) {
      if (original[key]) Object.defineProperty(globalThis, key, original[key]);
      else delete globalThis[key];
    }
  });
  return Harness;
}

test('paging and filtering keep drafts, jump to hidden errors and retry only failed rows', async t => {
  const render = mountEditor(t);
  let batch = render();
  const form = new FormData();
  for (const row of environments) {
    form.append('environment_ids', row.id);
    form.set(`baseline_${row.id}`, batch.baseline(row));
    form.set(`name_${row.id}`, row.name);
    form.set(`allow_match_input_${row.id}`, 'on');
  }
  function edit(id, name) {
    form.set(`name_${id}`, name);
    batch.changed({ currentTarget: form, target: new Element(id) });
    batch = render();
  }
  edit('2', '変更A');
  batch.goTo(2);
  batch = render();
  assert.equal(batch.editor('2').hidden, true);
  assert.equal(batch.editor('18').hidden, false);
  edit('18', '変更B');
  batch.filter('環境7');
  batch = render();
  assert.equal(batch.count, 1);
  assert.equal(batch.unsaved, 2);
  batch.jump('18');
  batch = render();
  assert.equal(batch.page, 2);
  assert.equal(batch.editor('18').open, true);
  assert.equal(batch.preview(environments[17]).name, '変更B');

  const requests = [];
  t.mock.method(globalThis, 'fetch', async (_, { body }) => {
    requests.push(body);
    const rows = body.getAll('environment_ids').map(id => ({
      id, label: id, status: id === '2' && requests.length === 1 ? 'validation' : 'success', message: ''
    }));
    return { ok: true, json: async () => batchResult('environment', rows) };
  });
  async function submit() {
    batch.submit({ currentTarget: form, nativeEvent: {}, preventDefault() {} });
    await new Promise(resolve => setImmediate(resolve));
    batch = render();
  }
  await submit();
  assert.deepEqual(requests[0].getAll('environment_ids'), environments.map(row => row.id));
  assert.equal(requests[0].get('name_2'), '変更A');
  assert.equal(JSON.parse(requests[0].get('baseline_2')).name, '環境2');
  assert.deepEqual(batch.unsavedRows.map(row => row.id), ['2']);
  batch.jump('2');
  batch = render();
  assert.equal(batch.page, 0);
  assert.equal(batch.editor('2').open, true);
  assert.equal(batch.editor('18').locked, true);
  edit('2', '修正後');
  await submit();
  assert.deepEqual(requests[1].getAll('environment_ids'), ['2']);
  assert.equal(requests[1].get('name_2'), '修正後');
  assert.equal(batch.unsaved, 0);
});
