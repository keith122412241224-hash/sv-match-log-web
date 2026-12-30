/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const actions = require('../src/app/actions');
const { GuestImportPrompt } = require('../src/components/guest/GuestImportPrompt');
const { GUEST_MATCHES_STORAGE_KEY: key } = require('../src/lib/guest-storage');

const first = { local_id: 'one', environment_id: 'env', my_deck_id: 'a', opponent_deck_id: 'b',
  result: 'win', turn_order: 'first', played_at: '2026-12-01T00:00:00Z' };
const added = { ...first, local_id: 'two' };
const edited = { ...first, result: 'lose' };

// Run the actual handlers and mount effect against a local, mutable browser snapshot.
function mount(t) {
  let raw = JSON.stringify([first]), index, effect;
  const slots = [], confirmations = [];
  const storage = {
    getItem: k => { assert.equal(k, key); return raw; },
    setItem: (k, value) => { assert.equal(k, key); raw = value; },
    removeItem: k => { assert.equal(k, key); raw = null; }
  };
  const oldWindow = global.window;
  global.window = { localStorage: storage, navigator: {}, confirm: text => { confirmations.push(text); return true; } };
  t.after(() => { if (oldWindow === undefined) delete global.window; else global.window = oldWindow; });
  t.mock.method(React, 'useState', initial => {
    const i = index++;
    if (!(i in slots)) slots[i] = initial;
    return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
  });
  t.mock.method(React, 'useRef', initial => slots[index++] ??= { current: initial });
  t.mock.method(React, 'useEffect', callback => { effect = callback; });
  const walk = n => Array.isArray(n) ? n.flatMap(walk) : React.isValidElement(n) ? [n, ...walk(n.props.children)] : [];
  const render = () => { index = 0; return walk(GuestImportPrompt({ownerId: "u"})); };
  render();
  effect();
  return {
    storage, confirmations,
    change: rows => storage.setItem(key, JSON.stringify(rows)),
    rows: () => JSON.parse(raw ?? '[]'),
    status: () => render().find(n => n.props.role === 'status')?.props.children,
    discard: () => render().find(n => n.type === 'button' && n.props.children === '破棄')?.props,
    submit: () => render().find(n => n.type === 'form').props.onSubmit({ preventDefault() {} })
  };
}

test('discard refreshes a stale count and requires separate confirmation, including after cancellation', async t => {
  const ui = mount(t);
  ui.change([added, first]);
  await ui.discard().onClick();
  assert.deepEqual(ui.rows(), [added, first]);
  assert.equal(ui.confirmations.length, 0);
  assert.match(ui.status(), /変更/);
  const accept = window.confirm;
  window.confirm = () => false;
  await ui.discard().onClick();
  assert.deepEqual(ui.rows(), [added, first]);
  window.confirm = accept;
  await ui.discard().onClick();
  assert.equal(ui.confirmations.length, 1);
  assert.match(ui.confirmations[0], /2件.*元に戻せません/s);
  assert.deepEqual(ui.rows(), []);
  assert.equal(ui.discard(), undefined);
});

test('discard detects same-count edits before and during confirmation, and preserves malformed storage', async t => {
  const ui = mount(t);
  ui.change([edited]);
  await ui.discard().onClick();
  assert.deepEqual(ui.rows(), [edited]);
  assert.equal(ui.confirmations.length, 0);
  window.confirm = () => { ui.change([first]); return true; };
  await ui.discard().onClick();
  assert.deepEqual(ui.rows(), [first]);
  ui.storage.setItem(key, '{broken');
  await ui.discard().onClick();
  assert.equal(ui.storage.getItem(key), '{broken');
});

test('an outdated guest import cannot upload unseen data', async t => {
  const ui = mount(t);
  const action = t.mock.method(actions, 'importGuestMatches', async () => ({ ok: false, importedIds: [] }));
  ui.change([edited]);
  await ui.submit();
  assert.equal(action.mock.callCount(), 0);
  assert.deepEqual(ui.rows(), [edited]);
});

test('import forbids duplicate operations, keeps concurrent edits/additions and blocks discard after cleanup failure', async t => {
  const ui = mount(t);
  const pending = Promise.withResolvers();
  const action = t.mock.method(actions, 'importGuestMatches', () => pending.promise);
  const stale = ui.discard();
  const saving = ui.submit();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ui.discard().disabled, true);
  await stale.onClick();
  await ui.submit();
  assert.equal(ui.confirmations.length, 0);
  assert.equal(action.mock.callCount(), 1);
  assert.deepEqual(ui.rows(), [first]);
  ui.change([added, edited]);
  pending.resolve({ ok: true, importedIds: ['one'], message: '完了' });
  await saving;
  assert.deepEqual(ui.rows(), [added, edited]);
  const write = ui.storage.setItem;
  ui.storage.setItem = (k, v) => { if (JSON.parse(v).length < 2) throw Error('Quota'); write(k, v); };
  await ui.submit();
  assert.equal(ui.discard().disabled, true);
  await stale.onClick();
  await ui.submit();
  assert.equal(action.mock.callCount(), 2);
  assert.deepEqual(ui.rows(), [added, edited]);
});

test('discard stops when another tab holds the import lock and rechecks after waiting for a writer', async t => {
  const ui = mount(t);
  let importing = true;
  window.navigator.locks = {
    request: async (name, options, run) => {
      if (name === key) { ui.change([added, first]); return options({}); }
      assert.deepEqual(options, { mode: 'exclusive', ifAvailable: true });
      return run(importing ? null : {});
    }
  };
  await ui.discard().onClick();
  assert.deepEqual(ui.rows(), [first]);
  assert.match(ui.status(), /別の/);
  importing = false;
  await ui.discard().onClick();
  assert.deepEqual(ui.rows(), [added, first]);
  assert.match(ui.status(), /変更/);
});

test('discard excludes unseen, unrecognized and malformed entries even when mixed with valid matches', async t => {
  const ui = mount(t);
  const unknown = [null, 'future', { version: 3, data: ['test'] }, { ...added, rank_tier: 'invalid' }];
  ui.change([unknown[0], first, ...unknown.slice(1)]);
  await ui.discard().onClick(); // stale
  assert.equal(ui.confirmations.length, 0);
  await ui.discard().onClick();
  assert.match(ui.confirmations[0], /1件を破棄/);
  assert.deepEqual(ui.rows(), unknown);
  assert.equal(ui.discard(), undefined);
});

test('guest prompt skips two closed batches, removes only the acknowledged tail and retains unknown rows', async t => {
  const ui = mount(t);
  const closed = Array.from({length:400}, (_,i) => ({...first, local_id:'old-'+i, environment_id:'closed'}));
  const action = t.mock.method(actions, 'importGuestMatches', async form => {
    assert.equal(form.get('guest_import_owner'), 'u');
    const rows = JSON.parse(form.get('guest_matches_json'));
    if (rows[0].environment_id === 'closed') {
      assert.equal(rows.length, 200);
      return {ok:false, skipped:true, importedIds:[], message:'対象外'};
    }
    assert.deepEqual(rows, [first]);
    return {ok:true, importedIds:['one'], message:'1件を新規保存しました。'};
  });
  ui.change([...closed, null, first]);
  await ui.submit(); // refresh unseen rows first
  await ui.submit();
  assert.equal(action.mock.callCount(), 3);
  assert.deepEqual(ui.rows(), [...closed, null]);
  assert.match(ui.status(), /1件を新規/);
});

test('guest prompt stops on a concurrent edit between batches and on an uncertain response', async t => {
  const ui = mount(t);
  const prefix = Array.from({length:200}, (_,i) => ({...first, local_id:'old-'+i}));
  ui.change([...prefix, first]);
  await ui.submit();
  const action = t.mock.method(actions, 'importGuestMatches', async () => {
    ui.change([...prefix, edited]);
    return {ok:false, skipped:true, importedIds:[], message:'対象外'};
  });
  await ui.submit();
  assert.equal(action.mock.callCount(), 1);
  assert.match(ui.status(), /変更/);
  action.mock.mockImplementation(async () => ({ok:false, importedIds:[], message:'確認できません'}));
  await ui.submit();
  assert.equal(action.mock.callCount(), 2);
  assert.match(ui.status(), /確認できません/);
  assert.deepEqual(ui.rows(), [...prefix, edited]);
});
