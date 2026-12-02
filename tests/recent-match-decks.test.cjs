/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { recentDeckKey, recentDeckIds, rememberRecentDeck, correctRecentDeck } = require('../src/lib/recent-match-decks');
const key = recentDeckKey('member-a');
const use = (deckId, seq, matchId = String(seq)) => ({
  deckId, matchId, savedAt: '2026-12-02T00:00:00.'+String(seq).padStart(6,'0')+'Z'
});

function storage(t) {
  const entries = new Map();
  const oldNavigator = Object.getOwnPropertyDescriptor(global, 'navigator');
  Object.defineProperty(global,'navigator',{configurable:true,value:{locks:{request: async (_, options, run) => run()}}});
  global.window = { localStorage: { getItem: k => entries.get(k) ?? null, setItem: (k, v) => entries.set(k, v) } };
  t.after(() => {
    delete global.window;
    if (oldNavigator) Object.defineProperty(global,'navigator',oldNavigator);
    else delete global.navigator;
  });
  return entries;
}

test('recent decks: bounded unique MRU, separate guest and member histories', async t => {
  storage(t);
  assert.equal(recentDeckKey(),null);
  for (const [i,deck] of ['A','B','C','A','D'].entries()) await rememberRecentDeck(key,use(deck,i));
  assert.deepEqual(recentDeckIds(key),['D','A','C']);
  await rememberRecentDeck(recentDeckKey('member-b'),use('Q',0));
  await rememberRecentDeck(recentDeckKey(undefined,true),use('G',0,null));
  assert.deepEqual(recentDeckIds(key),['D','A','C']);
  assert.deepEqual(recentDeckIds(recentDeckKey('member-b')),['Q']);
  assert.deepEqual(recentDeckIds(recentDeckKey(undefined,true)),['G']);
});

test('recent decks: corrections restore genuine earlier uses and the displaced third place', async t => {
  storage(t);
  for (const [i,deck] of ['A','B','C'].entries()) await rememberRecentDeck(key,use(deck,i));
  const before = await rememberRecentDeck(key,use('D',3));
  assert.deepEqual(before.map(row=>row.deckId),['C','B','A']);
  await correctRecentDeck(key,'3','B',before);
  assert.deepEqual(recentDeckIds(key),['B','C','A']);
  await correctRecentDeck(key,'3','A',before);
  assert.deepEqual(recentDeckIds(key),['A','C','B']);
  assert.equal(await rememberRecentDeck(key,use('D',3)),null);
  await rememberRecentDeck(key,use('E',4));
  await correctRecentDeck(key,'3','C',before);
  assert.deepEqual(recentDeckIds(key),['E','A','C']);
});

test('recent decks: DB creation order survives late replay, repeated decks and sub-millisecond ties', async t => {
  storage(t);
  const previous = await rememberRecentDeck(key,use('B',6));
  for (const [deck,seq] of [['C',4],['A',2],['B',3],['D',1],['A',2]]) await rememberRecentDeck(key,use(deck,seq));
  assert.deepEqual(recentDeckIds(key),['B','C','A']);
  await correctRecentDeck(key,'6','E',previous);
  assert.deepEqual(recentDeckIds(key),['E','C','A']);
  await rememberRecentDeck(key,use('Z',6,'z'));
  assert.deepEqual(recentDeckIds(key),['Z','E','C']);
});

test('recent decks: cancel a queued write at 200ms without retrying or writing outside the lock', async t => {
  const entries = storage(t);
  const granted = navigator.locks.request;
  let attempts = 0;
  navigator.locks.request = (_, { signal }) => new Promise((resolve, reject) => {
    attempts++;
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pending = rememberRecentDeck(key, use('A', 1));
  t.mock.timers.tick(200);
  assert.equal(await pending, null);
  assert.equal(attempts, 1);
  assert.equal(entries.has(key), false);
  navigator.locks.request = granted;
  await rememberRecentDeck(key, use('B', 2));
  assert.deepEqual(recentDeckIds(key), ['B']);
});

test('recent decks: malformed data, denied reads/writes and missing locks preserve match success', async t => {
  const entries=storage(t);
  for (const value of ['{','null','[]','{"ids":[null]}',JSON.stringify([use('A',1),null]),JSON.stringify([{...use('A',1),savedAt:'invalid'}]), JSON.stringify(Array(4).fill(use('A',1)))]) {
    entries.set(key,value);
    assert.deepEqual(recentDeckIds(key),[]);
  }
  assert.deepEqual(await rememberRecentDeck(key,use('A',2)),[]);
  const saved=entries.get(key), get=window.localStorage.getItem;
  window.localStorage.getItem=()=>{throw Error('denied');};
  assert.deepEqual(recentDeckIds(key),[]);
  assert.equal(await rememberRecentDeck(key,use('B',3)),null);
  assert.equal(entries.get(key),saved);
  window.localStorage.getItem=get;
  window.localStorage.setItem=()=>{throw Error('quota');};
  assert.equal(await rememberRecentDeck(key,use('B',3)),null);
  assert.equal(await correctRecentDeck(key,'2','B',[]),null);
  delete navigator.locks;
  assert.equal(await rememberRecentDeck(key,use('C',4)),null);
  assert.equal(entries.get(key),saved);
});
