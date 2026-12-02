/* eslint-disable @typescript-eslint/no-require-imports */
// Runs in a fresh in-memory PostgreSQL instance. No URLs, service keys or application records.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require(process.env.PGLITE_MODULE || path.resolve('build/migration-step2-baseline/tools/node_modules/@electric-sql/pglite'));
const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const [admin, member, env, otherEnv, old, fresh, other, deck] = Array.from({ length: 8 }, (_, i) => uuid(i + 1));
const migrationDir = path.resolve(__dirname, '../supabase/migrations');

test('environment review permissions, history and transactional publication', async t => {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema private; create schema auth;
    grant usage on schema auth, private to authenticated;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    create table public.admin_users(user_id uuid primary key);
    create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$
      select exists(select 1 from public.admin_users where user_id = auth.uid()) $$;
    create table public.environments(id uuid primary key);
    insert into public.admin_users values ('${admin}');
    insert into public.environments values ('${env}'), ('${otherEnv}');`);
  const filename = fs.readdirSync(migrationDir).find(name => name.endsWith('_environment_review.sql'));
  await db.exec(fs.readFileSync(path.join(migrationDir, filename), 'utf8'));

  const projectionV2 = fs.readdirSync(migrationDir).find(name => name.endsWith('_environment_review_v2_publication.sql'));
  await db.exec(fs.readFileSync(path.join(migrationDir, projectionV2), 'utf8'));
  async function identity(user, claim = { is_anonymous: false }, role = 'authenticated') {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)", [user, JSON.stringify(claim)]);
    assert.ok(['authenticated', 'anon', 'service_role'].includes(role));
    await db.exec('set role ' + role);
  }
  async function rows(sql, params = []) { return (await db.query(sql, params)).rows; }
  const count = async table => (await rows('select count(*)::int as n from public.environment_review_' + table))[0].n;
  const publication = async () => (await rows('select * from public.environment_review_publications where environment_id=$1', [env]))[0];
  const revision = async id => (await rows('select revision from public.environment_review_runs where id=$1', [id]))[0].revision;
  const snapshot = (id, environmentId, asOf) => ({
    snapshotId: id, environmentId, asOf, matchCount: 4, shortMatchCount: 2,
    periodStart: '2020-01-01T00:00:00Z', shortPeriodStart: '2020-01-02T00:00:00Z',
    ranks: ['unranked'], environmentName: 'テスト環境',
    decks: [{ deckId: deck, count: 8, winRate: 50, dataTier: null, concentration: 1 }], pairs: [],
    distribution: { internal: 'privateMeasurement' },
  });
  const create = s => rows('select public.environment_review_create($1,$2,$3,$4)', [s.snapshotId,s.environmentId,s.asOf,JSON.stringify(s)]);
  const doc = (s, summary) => ({
    snapshotId: s.snapshotId, environmentId: s.environmentId, public: {
      overview: { facts: summary, hypothesis: '' }, comparison: 'unavailable', changes: '', pairs: [],
      decks: [{ deckId: deck, tier: null, reason: '評価保留', confidence: '判断保留', divergence: null }],
    },
    internal: { evidence: 'privateSource' },
  });
  const projection = (s, d) => {
    const projected = structuredClone(s);
    delete projected.distribution;
    delete projected.decks[0].concentration;
    return { snapshot: projected, evaluation: d.public, previousTiers: s.snapshotId === fresh ? { [deck]: null } : {} };
  };
  const step = (id, rev, action, d, p, reason, expected, edition = null) => rows(
    'select public.environment_review_transition($1,$2,$3,$4,$5,$6,$7,$8)',
    [id,rev,action,d ? JSON.stringify(d) : null,p ? JSON.stringify(p) : null,reason,expected,edition]);
  const first = snapshot(old, env, '2020-01-05T00:00:00Z');
  const last = snapshot(fresh, env, '2020-01-06T00:00:00Z');
  const separate = snapshot(other, otherEnv, '2020-01-06T00:00:00Z');
  const a = doc(first, '初回'), b = doc(last, '更新');
  await identity(admin);
  await create(first);
  await assert.rejects(create(first), /duplicate key/);
  await create(last);
  await create(separate);
  assert.equal(await count('runs'), 3);
  await assert.rejects(step(old,0,'save',b,null,null,null), /invalid_review_identity/);
  const privateField = structuredClone(a);
  privateField.public.decks[0].sourceIds = ['admin-only'];
  await assert.rejects(step(old,0,'save',privateField,null,null,null), /invalid_review_identity/);
  await step(old,0,'save',a,null,null,null);
  await assert.rejects(step(old,0,'save',a,null,'再試行',null), /review_conflict/);
  await assert.rejects(step(old,1,'save',a,null,'再試行',null), /duplicate_analysis/);
  await assert.rejects(step(old,1,'save',doc(first,'修正'),null,null,null), /review_reason_required/);
  const tampered = projection(first, a);
  tampered.snapshot.decks[0].winRate = 99;
  await assert.rejects(step(old,1,'publish',null,tampered,null,null), /invalid_review_projection/);
  await assert.rejects(step(old,1,'publish',null,{...projection(first,a), internal: a.internal},null,null), /invalid_review_projection/);
  assert.equal(await revision(old), 1);
  assert.equal(await count('publications'), 0);

  await identity(member);
  assert.equal(await count('runs'), 0);
  assert.equal(await count('events'), 0);
  await assert.rejects(create(first), /admin_required/);
  await assert.rejects(step(old,1,'publish',null,projection(first,a),null,null), /admin_required/);
  await assert.rejects(db.exec("update public.environment_review_runs set status = 'published'"), /permission denied/);
  await identity(admin);
  await step(old,1,'publish',null,projection(first,a),null,null);
  // Upgrade a populated pilot: the historical publication must remain private.
  await db.exec('reset role');
  const memberMigration = fs.readdirSync(migrationDir).find(name => name.endsWith('_environment_review_member_release.sql'));
  await db.exec(fs.readFileSync(path.join(migrationDir,memberMigration),'utf8'));
  await identity(admin);
  const memberAction = (action,envId,id,sourceAt,expected) => rows(
    'select public.environment_review_member_action($1,$2,$3,$4,$5)',[envId,id,sourceAt,expected,action]);
  const sourceTime = async () => (await rows('select published_at::text as ts from public.environment_review_publications where environment_id=$1',[env]))[0].ts;
  const memberRow = async () => (await rows('select * from public.environment_review_member_releases where environment_id=$1',[env]))[0];
  const oldTime = await sourceTime();
  assert.equal(await count('member_releases'),0);
  await assert.rejects(memberAction('member_publish',otherEnv,old,oldTime,null),/review_conflict/);
  await memberAction('member_publish',env,old,oldTime,null);
  const approved = await memberRow();
  assert.deepEqual(approved.payload.previousTiers,{});
  assert.deepEqual(approved.payload.evaluation.decks,[{deckId:deck,tier:null,reason:'評価保留'}]);
  assert.doesNotMatch(JSON.stringify(approved.payload),/sourceIds|confidence|divergence|internal|privateSource|byDay|evidence/);
  await assert.rejects(memberAction('member_publish',env,old,oldTime,null),/review_conflict/);
  const originalDate = (await publication()).published_at.toISOString();
  assert.deepEqual((await publication()).payload, projection(first,a));
  await step(old,2,'save',doc(first,'未公開の修正'),null,'修正理由',old);
  assert.deepEqual((await publication()).payload, projection(first,a));

  await identity(member);
  assert.equal(await count('publications'), 0);
  assert.equal(await publication(),undefined);
  assert.deepEqual(await memberRow(),approved);
  await assert.rejects(memberAction('member_stop',env,old,oldTime,approved.edition), /admin_required/);
  await assert.rejects(db.exec('delete from public.environment_review_member_releases'), /permission denied/);
  assert.equal(await count('runs'), 0);
  assert.equal(await count('events'), 0);
  for (const claim of [{ is_anonymous: true }, {}, { is_anonymous: 'false' }]) {
    await identity(admin, claim);
    assert.equal(await count('publications'), 0);
    assert.equal(await count('runs'), 0);
    assert.equal(await count('member_releases'),0);
    await assert.rejects(create(first), /admin_required/);
  }
  for (const role of ['anon', 'service_role']) {
    await identity('', {}, role);
    await assert.rejects(count('publications'), /permission denied/);
    await assert.rejects(count('member_releases'), /permission denied/);
    await assert.rejects(create(first), /permission denied/);
  }

  await identity(admin);
  await step(fresh,0,'save',b,null,null,old);
  await assert.rejects(step(old,3,'publish',null,projection(first,doc(first,'未公開の修正')),null,old), /older_review/);
  await assert.rejects(step(fresh,1,'publish',null,projection(last,b),null,null), /review_conflict/);
  await step(fresh,1,'publish',null,projection(last,b),null,old);
  assert.equal((await publication()).run_id, fresh);
  const firstEdition = (await rows("select id from public.environment_review_events where run_id=$1 and action='publish'", [fresh]))[0].id;
  const firstTime = await sourceTime();
  assert.deepEqual(await memberRow(),approved);
  await assert.rejects(memberAction('member_publish',env,old,oldTime,approved.edition),/review_conflict/);
  const bEdit = doc(last, '訂正');
  await step(fresh,2,'save',bEdit,null,'記述の訂正',fresh);
  await step(fresh,3,'publish',null,projection(last,bEdit),null,fresh);
  await assert.rejects(memberAction('member_publish',env,fresh,firstTime,approved.edition),/review_conflict/);
  const editedTime = await sourceTime();
  await memberAction('member_publish',env,fresh,editedTime,approved.edition);
  const editedRelease = await memberRow();
  assert.deepEqual(editedRelease.payload.previousTiers,{[deck]:null});
  await step(fresh,4,'restore',null,null,'公開時点の初版に戻す',fresh,firstEdition);
  assert.deepEqual((await publication()).payload.evaluation, b.public);
  await assert.rejects(step(old,await revision(old),'restore',null,null,'別スナップショットの履歴',fresh,firstEdition), /review_not_restorable/);
  assert.deepEqual(await memberRow(),editedRelease);
  await assert.rejects(memberAction('member_stop',env,old,oldTime,approved.edition),/review_conflict/);
  await memberAction('member_stop',env,fresh,editedTime,editedRelease.edition);
  await assert.rejects(memberAction('member_publish',env,fresh,firstTime,null),/review_conflict/);
  await identity(member);
  assert.equal(await count('member_releases'),0);
  await identity(admin);
  const lastSuccess = (await publication()).published_at.toISOString();
  await rows('select public.environment_review_failure($1,$2,$3)', [env, fresh, '入力に問題があります']);
  assert.equal((await publication()).published_at.toISOString(), lastSuccess);
  await assert.rejects(rows('select public.environment_review_failure($1,$2,$3)', [otherEnv, fresh, 'error']), /foreign key/);
  await assert.rejects(step(old,await revision(old),'restore',null,null,'復元',old), /review_conflict/);
  await assert.rejects(step(old,await revision(old),'restore',null,null,null,fresh), /review_reason_required/);
  await step(old,await revision(old),'restore',null,null,'前回を復元',fresh);
  assert.equal((await publication()).published_at.toISOString(), originalDate);
  assert.deepEqual((await publication()).payload, projection(first,a));
  await assert.rejects(step(fresh,await revision(fresh),'withdraw',null,null,null,old), /not_current_publication/);
  await step(old,await revision(old),'withdraw',null,null,'確認中',old);
  assert.equal(await count('publications'), 0);
  await step(old,await revision(old),'restore',null,null,'確認済み',null);
  assert.equal(await count('publications'), 1);
  const events = await rows("select before_data,after_data,reason from public.environment_review_events where action='save' and reason='修正理由'");
  assert.equal(events[0].before_data.analysis.public.overview.facts, '初回');
  assert.equal(events[0].after_data.analysis.public.overview.facts, '未公開の修正');
  assert.equal((await rows('select payload from public.environment_review_publications where environment_id=$1', [otherEnv])).length, 0);
  const modern = {...separate,snapshotId:uuid(81),schemaVersion:2,ruleVersion:'environment-review-v2',promptVersion:'environment-review-prompt-v2'};
  const rate = {count:40,wins:20,winRate:50,registrations:40,encounters:40,encounterRate:100,useCount:40,useWinRate:50};
  modern.decks = [{...modern.decks[0],name:'検証用',className:'エルフ',...rate,short:{...rate,privateSource:'hidden'},byDay:{},byRank:{},
    eligibleCount:40,eligibleWinRate:50,interval95:[35,65],dataTier:3,model:{measuredConfidence:'低',internal:'hidden'}}];
  const proposed = {...doc(modern,'集計結果'),schemaVersion:2,promptVersion:modern.promptVersion,internal:{sources:[],evidence:[]}};
  proposed.public.decks[0].tier=1;
  await rows('select public.environment_review_create($1,$2,$3,$4,$5)',[modern.snapshotId,otherEnv,modern.asOf,JSON.stringify(modern),'auto']);
  await assert.rejects(step(modern.snapshotId,0,'save',{...proposed,schemaVersion:1},null,null,null),/versions_match/);
  await step(modern.snapshotId,0,'save',proposed,null,null,null);
  const { memberSnapshot } = require('../src/lib/environment-review/publication');
  const payload = {snapshot:memberSnapshot(modern),evaluation:proposed.public,previousTiers:{}};
  assert.doesNotMatch(JSON.stringify(payload),/privateSource|hidden/);
  const publish = (rev,edition) => rows('select public.environment_review_publish_v2($1,$2,$3,$4,$5,$6)',
    [modern.snapshotId,rev,JSON.stringify(payload),'',null,edition]);
  await assert.rejects(publish(1,null), /review_manual_approval_required/);
  proposed.public.decks[0].tier=3;
  await step(modern.snapshotId,1,'save',proposed,null,'補正を撤回',null);
  await assert.rejects(publish(2,'2000-01-01Z'), /review_conflict/);
  await publish(2,null);
  await identity(member);
  assert.equal(await count('publications'),0);
  await assert.rejects(publish(3,null), /no rows|permission denied|admin_required/i);
  await identity(admin);
  const modernPublished=(await rows('select payload from public.environment_review_publications where environment_id=$1',[otherEnv]))[0].payload;
  assert.deepEqual(modernPublished,payload);
});

test('public Tier RPC exposes only the current approved edition, across publish, replacement, stop and revoke', async t => {
  const { setup, ids } = require('./match-mutations-db.cjs');
  const migration = '20261202070254_public_environment_tiers.sql';
  const rpc = 'public.get_current_public_environment_tiers()';
  const helper = 'private.current_public_environment_tiers()';
  const { db, claim } = await setup({ stopBeforeMigration: migration });
  t.after(() => db.close());
  const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  const catalog = async () => ({
    relations: (await db.query("select oid, relowner, relacl::text, relrowsecurity, relforcerowsecurity from pg_class where relnamespace in ('public'::regnamespace,'private'::regnamespace) order by oid")).rows,
    policies: (await db.query("select * from pg_policies where schemaname in ('public','private') order by tablename,policyname")).rows,
    functions: (await db.query("select oid, proowner, proacl::text, pg_get_functiondef(oid) from pg_proc where pronamespace in ('public'::regnamespace,'private'::regnamespace) and proname not in ('get_current_public_environment_tiers','current_public_environment_tiers') order by oid")).rows,
  });
  const window = async next => {
    await db.exec('reset role');
    await db.query('update public.environments set allow_match_input = (id=$1), match_input_start_at=null, match_input_end_at=null',[next]);
  };
  await window(ids.env);
  const run = uuid(700);
  const oldId = '5fa97cd2-2607-4d66-bfb2-d8db0cd85914';
  const currentId = '45ac59ea-037c-4b2f-8334-9bdd3839f4c3';
  const fixtures = [
    [uuid(110),'ランプドラゴン','ドラゴン',2,9], [uuid(111),'コンボエルフ','エルフ',1,21],
    [oldId,'連携ロイヤル','ロイヤル',null,33], [currentId,'連携ロイヤル','ロイヤル',2,15],
    [uuid(113),'スペルウィッチ','ウィッチ',3,9], [uuid(114),'守護ビショップ','ビショップ',4,9],
    [uuid(115),'進化ナイトメア','ナイトメア',null,18], [uuid(116),'AFネメシス','ネメシス',5,3],
    [uuid(117),'テンポエルフ','エルフ',2,9],
  ];
  const start = '2026-10-01T00:00:00Z', end = '2026-10-05T00:00:00Z';
  const snapshot = { environmentId:ids.env, environmentName:'能力調整後の環境', periodStart:start, asOf:end, matchCount:160,
    decks:fixtures.map(([deckId,name,className,,encounterRate])=>({deckId,name,className,encounterRate,winRate:57.1})),pairs:[] };
  const evaluation = { overview:{facts:'PRIVATE_FACT'},decks:fixtures.map(([deckId,,,tier])=>({deckId,tier,reason:'PRIVATE_REASON'})),pairs:[],changes:'PRIVATE_SOURCE' };
  const payload = { snapshot, evaluation, previousTiers:{} };
  await db.query("insert into public.environment_review_runs(id,environment_id,as_of,snapshot,mode) values($1,$2,$3,$4,'manual')",[run,ids.env,end,JSON.stringify(snapshot)]);
  await db.query("insert into public.environment_review_publications(environment_id,run_id,as_of,published_at,payload) values($1,$2,$3,$3,$4)",[ids.env,run,end,JSON.stringify(payload)]);
  const publish = async (action,source,edition) => {
    await claim(ids.a);
    await db.query('select public.environment_review_member_action($1,$2,$3,$4,$5)',[ids.env,run,source,edition,action]);
    return one('select edition, published_at::text, payload from public.environment_review_member_releases where environment_id=$1',[ids.env]);
  };
  // Already member-approved before the new migration: it becomes eligible at EXECUTE grant.
  let member = await publish('member_publish',end,null);
  await db.exec('reset role');
  const before = await catalog();
  await db.exec(fs.readFileSync(path.join(migrationDir,migration),'utf8'));
  assert.deepEqual(await catalog(),before);
  const read = async () => (await one('select '+rpc+' as result')).result;
  const expected = [1,3,0,8,4,5,7,6].map(i=>{
    const [,name,className,tier]=fixtures[i]; return {tier:tier ?? 5,name,className};
  });
  const first = await read();
  assert.deepEqual(first, {environmentName:snapshot.environmentName,periodStart:start,periodEnd:end,publishedAt:first.publishedAt,decks:expected});
  assert.equal(Date.parse(first.publishedAt),Date.parse(member.published_at));
  if (process.env.PUBLIC_TIER_EVIDENCE_DIR) {
    const output=process.env.PUBLIC_TIER_EVIDENCE_DIR;
    fs.writeFileSync(path.join(output,'public.json'),JSON.stringify(first));
    fs.writeFileSync(path.join(output,'member.json'),JSON.stringify(member));
  }
  for(const [who,anonymous] of [[null,false],[ids.b,true],[ids.b,false],[ids.a,false]]){
    await claim(who);
    if(anonymous) await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:who,is_anonymous:true})]);
    assert.deepEqual(await read(),first);
    await assert.rejects(db.query('select public.get_current_public_environment_tiers($1::uuid)',[ids.env2]),err=>err.code==='42883');
    if (!who) await assert.rejects(db.query('select payload from public.environment_review_member_releases'),err=>err.code==='42501');
    else if (anonymous) assert.equal((await db.query('select payload from public.environment_review_member_releases')).rows.length,0);
  }
  const editedAt='2026-10-06T00:00:00Z';
  await db.exec('reset role');
  evaluation.decks[2].tier=1; // A classified legacy row must not be hidden.
  await db.query('update public.environment_review_publications set published_at=$1,payload=$2 where environment_id=$3',[editedAt,JSON.stringify(payload),ids.env]);
  await claim(null); assert.deepEqual(await read(),first,'admin-only replacement stays private');
  member=await publish('member_publish',editedAt,member.edition);
  await claim(null);
  const updated=await read();
  assert.ok(Date.parse(updated.publishedAt)>=Date.parse(first.publishedAt));
  assert.deepEqual(updated.decks,[{name:'連携ロイヤル',className:'ロイヤル',tier:1},...expected]);
  await window(ids.env2); await claim(null); assert.equal(await read(),null,'no fallback to old environment');
  await window(ids.env); await claim(null); assert.deepEqual(await read(),updated);
  member=await publish('member_stop',editedAt,member.edition);
  await claim(null); assert.equal(await read(),null);
  await publish('member_publish',editedAt,member.edition);
  await claim(null); assert.deepEqual((await read()).decks,updated.decks);
  await db.exec('reset role');
  const helperOid = (await one('select $1::regprocedure::oid as oid',[helper])).oid;
  await db.exec('revoke execute on function '+rpc+', '+helper+' from public, anon, authenticated');
  for(const who of [null,ids.b,ids.a]){
    await claim(who);
    await assert.rejects(read(),err=>err.code==='42501');
    assert.equal((await one("select has_function_privilege(current_user,$1::oid,'EXECUTE') ok",[helperOid])).ok,false);
  }
});
