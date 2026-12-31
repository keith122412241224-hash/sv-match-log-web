/* eslint-disable @typescript-eslint/no-require-imports */
// Only the Supabase client and Next cache boundaries are mocked. The match
// actions run against the full migrations and RLS in disposable PostgreSQL.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { setup, ids } = require('./match-mutations-db.cjs');

function memberClient(db, Query) {
  const user = { id: ids.a, is_anonymous: false };
  class Select extends Query {
    abortSignal() { return this; }
  }
  return {
    auth: { getUser: async () => ({ data: { user } }) },
    from: table => new Select(table),
    rpc(name, args) {
      assert.equal(name, 'save_member_match');
      assert.deepEqual(Object.keys(args).sort(), ['p_build_id', 'p_id', 'p_match', 'p_request_id']);
      return {
        async maybeSingle() {
          try {
            const { rows } = await db.query(
              'select * from public.save_member_match(p_match=>$1::jsonb,p_id=>$2::uuid,p_request_id=>$3::uuid,p_build_id=>$4::uuid)',
              [JSON.stringify(args.p_match), args.p_id, args.p_request_id, args.p_build_id]
            );
            return { data: rows[0] ?? null, error: null };
          } catch (error) {
            return { data: null, error: { message: error.message, code: error.code } };
          }
        }
      };
    }
  };
}

function form(id, build, deck = ids.arch) {
  const result = new FormData();
  const data = {
    request_id: id, environment_id: ids.env, my_archetype_id: deck, opponent_archetype_id: ids.arch2,
    turn_order: 'first', result: 'win', next_action: 'continue'
  };
  for (const [key, value] of Object.entries(data)) result.set(key, value);
  if (build !== undefined) result.set('my_build_id', build);
  return result;
}

test('member match actions persist and replay private builds while keeping historical edits independent', async t => {
  const { db, claim, Query } = await setup();
  t.after(() => db.close());
  const client = memberClient(db, Query);
  t.mock.method(require('../src/lib/supabase/server'), 'createSupabaseServerClient', async () => client);
  t.mock.method(require('next/cache'), 'revalidatePath', () => {});
  const { createMatchInline, updateMatchInline, getMatchForEdit, deleteMatchInline } = require('../src/app/actions');
  const { getMemberDeckState, readMatchBuild } = require('../src/lib/member-decks-server');
  await claim();
  const add = async (deck, name) => (await db.query(
    'insert into public.deck_builds(archetype_id,name) values ($1,$2) returning id', [deck, name]
  )).rows[0].id;
  const buildA = await add(ids.arch, 'A');
  const buildB = await add(ids.arch, 'B');
  const other = await add(ids.arch2, 'other');
  const active = async () => (await getMemberDeckState(false)).active[ids.arch];

  const reqId = crypto.randomUUID();
  const saved = await createMatchInline(form(reqId, buildA));
  assert.equal(saved.status, 'inserted');
  const match = saved.matchId;
  assert.equal(await readMatchBuild(match), buildA);
  assert.equal(await active(), buildA);
  assert.equal((await createMatchInline(form(reqId, buildA))).status, 'replayed');
  assert.equal((await createMatchInline(form(reqId, buildB))).status, 'conflict');
  assert.equal((await createMatchInline(form(reqId))).status, 'conflict');

  // Never acknowledge an uncertain assignment as "no build".
  const from = client.from;
  client.from = table => {
    const query = from(table);
    if (table === 'match_builds') query.maybeSingle = async () => ({ error: { code: 'synthetic' }, data: null });
    return query;
  };
  assert.equal((await createMatchInline(form(reqId, buildA))).status, 'error');
  assert.equal((await getMatchForEdit(match)).data, undefined);
  client.from = from;

  const before = await getMatchForEdit(match);
  assert.equal(before.data.match.my_build_id, buildA);
  assert.equal(before.data.memberDecks.builds.length, 3);
  const edit = form(reqId, buildB);
  edit.set('result', 'lose');
  assert.equal((await updateMatchInline(match, edit)).ok, true);
  assert.equal(await readMatchBuild(match), buildB);
  assert.equal(await active(), buildA);

  // An archived build remains attached to past matches only.
  await db.query('update public.deck_builds set archived=true where id=$1', [buildB]);
  assert.equal((await updateMatchInline(match, form(reqId, buildB))).ok, true);
  assert.equal((await createMatchInline(form(crypto.randomUUID(), buildB))).ok, false);
  assert.equal((await getMatchForEdit(match)).data.match.my_build_id, buildB);
  assert.equal(await active(), buildA);
  assert.equal((await getMatchForEdit(ids.other)).data, undefined);
  assert.equal((await updateMatchInline(ids.other, form(reqId, buildA))).ok, false);
  await db.query('update public.deck_builds set archived=false where id=$1', [buildB]);

  // Older editors omit the field. Only changing decks or explicitly selecting
  // no build clears the assignment, and neither edit changes the active build.
  assert.equal((await updateMatchInline(match, form(reqId))).ok, true);
  assert.equal(await readMatchBuild(match), buildB);
  assert.equal((await updateMatchInline(match, form(reqId, other))).ok, false);
  assert.equal(await readMatchBuild(match), buildB);
  assert.equal((await updateMatchInline(match, form(reqId, ''))).ok, true);
  assert.equal(await readMatchBuild(match), null);
  assert.equal((await updateMatchInline(match, form(reqId, buildB))).ok, true);
  assert.equal((await updateMatchInline(match, form(reqId, undefined, ids.arch2))).ok, true);
  assert.equal(await readMatchBuild(match), null);
  assert.equal(await active(), buildA);

  const none = await createMatchInline(form(crypto.randomUUID(), ''));
  assert.equal(none.ok, true);
  assert.equal(await readMatchBuild(none.matchId), null);
  assert.equal(await active(), null);
  const legacy = await createMatchInline(form(crypto.randomUUID()));
  assert.equal(legacy.ok, true);
  assert.equal(await readMatchBuild(legacy.matchId), null);
  assert.equal((await deleteMatchInline(match)).ok, true);
  assert.equal((await createMatchInline(form(crypto.randomUUID(), other))).ok, false);
  const count = await db.query('select count(*)::int as n from public.matches where user_id=$1', [ids.a]);
  assert.equal(count.rows[0].n, 3); // Seed + unassigned + legacy; all rejected writes rolled back.
});

test('member recovery checks never recreate deleted matches or overwrite edits, and rejections unlock correction', async t => {
  const { db, claim, Query } = await setup();
  t.after(() => db.close());
  const client = memberClient(db, Query);
  t.mock.method(require('../src/lib/supabase/server'), 'createSupabaseServerClient', async () => client);
  t.mock.method(require('next/cache'), 'revalidatePath', () => {});
  const { createMatchInline, updateMatchInline, deleteMatchInline } = require('../src/app/actions');
  const { submitMatchSubmission, releaseMatchSubmission, readMatchSubmission, submissionForm } = require('../src/lib/match-submission');
  const records = new Map();
  global.window = new EventTarget();
  global.sessionStorage = {
    getItem: k => records.get(k) ?? null, setItem: (k,v) => records.set(k,v), removeItem: k => records.delete(k)
  };
  t.after(() => { delete global.window; delete global.sessionStorage; });
  await claim();
  const matches = async () => (await db.query(
    'select id, request_id, result from public.matches where user_id=$1 and request_id is not null', [ids.a]
  )).rows;
  const submit = (draft, save = createMatchInline) => submitMatchSubmission(ids.a, draft, save);
  const pending = () => readMatchSubmission(ids.a);
  const check = () => submit(submissionForm(pending()));
  const build = (await db.query(
    "insert into public.deck_builds(archetype_id,name) values ($1,'A') returning id", [ids.arch]
  )).rows[0].id;
  await db.query('update public.deck_builds set archived=true where id=$1', [build]);
  assert.equal((await submit(form('',build))).status, 'rejected');
  assert.equal(pending(), null);
  assert.deepEqual(await matches(), []);

  let matchId;
  await assert.rejects(submit(form('', ''), async request => {
    const saved = await createMatchInline(request);
    assert.equal(saved.ok, true);
    matchId = saved.matchId;
    throw Error('lost response');
  }), /保存結果/);
  const original = pending();
  const edit = form('', '');
  edit.set('result', 'lose');
  assert.equal((await updateMatchInline(matchId, edit)).ok, true);
  assert.equal((await check()).status, 'conflict');
  assert.deepEqual(await matches(), [{ id: matchId, request_id: original.id, result: 'lose' }]);
  assert.deepEqual(pending(), original);
  releaseMatchSubmission(ids.a, original.id);
  assert.equal(pending(), null);

  await assert.rejects(submit(form('', undefined), async request => {
    matchId = (await createMatchInline(request)).matchId;
    throw Error('lost response');
  }), /保存結果/);
  assert.equal((await deleteMatchInline(matchId)).ok, true);
  const lost = pending();
  const from = client.from;
  const reads = [];
  client.from = table => { reads.push(table); return from(table); };
  assert.equal((await check()).status, 'missing');
  assert.equal((await submit(form('', undefined))).status, 'missing');
  assert.deepEqual(reads, ['matches', 'matches']);
  assert.deepEqual(pending(), lost);
  assert.equal((await matches()).length, 1);
  releaseMatchSubmission(ids.a, lost.id);
  assert.equal(pending(), null);
  await assert.rejects(submit(submissionForm(lost)), /確認情報/);
  assert.equal((await matches()).length, 1);

  await assert.rejects(submit(form('', ''), async () => { throw Error('offline'); }), /保存結果/);
  const offline = pending();
  assert.equal((await check()).status, 'missing');
  const changedUser = t.mock.method(client.auth, 'getUser', async () => ({ data: { user: {id: ids.b, is_anonymous: false} } }));
  assert.equal((await check()).status, 'error');
  assert.equal((await submitMatchSubmission(ids.a, submissionForm(offline), createMatchInline, offline.id)).status, 'error');
  assert.deepEqual(pending(), offline);
  changedUser.mock.restore();
  const resent = await submitMatchSubmission(ids.a, submissionForm(offline), createMatchInline, offline.id);
  assert.equal(resent.status, 'inserted');
  assert.equal(pending(), null);
  assert.equal((await matches()).filter(row => row.request_id === offline.id).length, 1);
});

test('Other decks retain class, personal builds, edits and guest import identities on both sides', async t => {
  const { db, claim, Query } = await setup();
  t.after(() => db.close());
  const client = memberClient(db, Query);
  t.mock.method(require('../src/lib/supabase/server'), 'createSupabaseServerClient', async () => client);
  t.mock.method(require('next/cache'), 'revalidatePath', () => {});
  const { createMatchInline, updateMatchInline, getMatchForEdit, importGuestMatches } = require('../src/app/actions');
  const { rows: choices } = await db.query(`insert into public.deck_archetypes(name,class_name,is_other)
    values ('その他ウィッチ','ウィッチ',true),('その他エルフ','エルフ',true) returning id, name`);
  const mine = choices.find(d => d.name === 'その他ウィッチ').id;
  const opponent = choices.find(d => d.name === 'その他エルフ').id;
  await claim();
  const { rows: builds } = await db.query(`insert into public.deck_builds(archetype_id,name)
    values ($1,'自作A'),($1,'自作B') returning id`, [mine]);
  const record = form(crypto.randomUUID(), builds[0].id, mine);
  record.set('opponent_archetype_id', opponent);
  const saved = await createMatchInline(record);
  assert.equal(saved.status, 'inserted');
  const read = async () => (await getMatchForEdit(saved.matchId)).data.match;
  assert.equal((await read()).my_build_id, builds[0].id);
  record.set('my_build_id', builds[1].id);
  assert.equal((await updateMatchInline(saved.matchId, record)).ok, true);
  const edited = await read();
  assert.deepEqual([edited.my_archetype_id, edited.opponent_archetype_id, edited.my_build_id], [mine, opponent, builds[1].id]);
  const guest = new FormData();
  guest.set('guest_matches_json', JSON.stringify([{
    local_id: 'guest-other', environment_id: ids.env, my_deck_id: opponent, opponent_deck_id: mine,
    my_archetype_id: opponent, opponent_archetype_id: mine, result: 'lose',
    turn_order: 'second', played_at: new Date().toISOString()
  }]));
  for (let i = 0; i < 2; i++) assert.deepEqual((await importGuestMatches(guest)).importedIds, ['guest-other']);
  const imports = await db.query(`select a.class_name as mine, b.class_name as opponent,
    m.my_archetype_id, m.opponent_archetype_id from public.matches m
    join public.decks a on m.my_deck_id=a.id join public.decks b on m.opponent_deck_id=b.id
    where m.guest_import_id='guest-other'`);
  assert.deepEqual(imports.rows, [{ mine: 'エルフ', opponent: 'ウィッチ', my_archetype_id: opponent, opponent_archetype_id: mine }]);
});
