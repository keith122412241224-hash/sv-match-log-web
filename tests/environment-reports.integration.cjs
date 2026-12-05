/* eslint-disable @typescript-eslint/no-require-imports */
const {test} = require('node:test');
const {randomUUID} = require('node:crypto');
const assert = require('node:assert/strict');
const {setup} = require('./match-mutations-db.cjs');
const {RANK_ATOMS} = require('../src/lib/rank-selection');
const {buildPeriodSnapshot} = require('../src/lib/environment-review/period-source');
const {memberSnapshot} = require('../src/lib/environment-review/publication');

test('report archive pins frozen measurements, separates approval and honors source withdrawal',async t=>{
  const {db,ids,claim}=await setup();
  t.after(()=>db.close());
  const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
  const start='2026-01-01T00:00:00.000Z', end='2026-01-08T00:00:00.000Z';
  const catalog=Array.from({length:6},(_,i)=>({id:uuid(100+i),name:'合成'+i,class_name:'エルフ',is_active:true,is_other:false}));
  const observations=catalog.flatMap((d,i)=>Array.from({length:12+i},(_,j)=>({
    my:catalog[(i+1)%6].id,opp:d.id,user:uuid(300+j%3),total:1,wins:j%2,window:3,
    day:'2026-01-07',turn:'first',rank:'unranked'})));
  const snapshot=buildPeriodSnapshot({environmentId:ids.env,environmentName:'合成環境',environmentStart:start,asOf:end},catalog,observations,uuid(900));
  assert.deepEqual(snapshot.ranks,RANK_ATOMS);
  const release={snapshot:{environmentId:ids.env,environmentName:'合成環境',periodStart:start,asOf:end,
    decks:snapshot.decks.map(({deckId,name,className,encounterRate})=>({deckId,name,className,encounterRate}))},
    evaluation:{overview:{facts:'管理者のみの根拠'},decks:catalog.map((d,i)=>({deckId:d.id,tier:Math.min(5,i+1)}))}};
  async function seed(s, edition) {
    await db.exec('reset role');
    await db.query("insert into public.environment_review_runs(id,environment_id,as_of,snapshot,mode) values($1,$2,$3,$4,'manual')",
      [s.snapshotId,ids.env,s.asOf,s]);
    await db.query(`insert into public.environment_review_member_releases values($1,$2,$3,$3,$3,$4,true,$5)
      on conflict(environment_id) do update set run_id=excluded.run_id,as_of=excluded.as_of,source_published_at=excluded.as_of,
      payload=excluded.payload,edition=excluded.edition,active=true`,
      [ids.env,s.snapshotId,s.asOf,edition,{...release,snapshot:{...release.snapshot,asOf:s.asOf}}]);
    await claim(ids.a);
  }
  const one=uuid(901), next=uuid(902);
  const manage=async(action,edition=one,revision=null,text=null,confirm=false)=>(await db.query(
    'select public.manage_environment_report($1,$2,$3,$4,$5,$6) v',[ids.env,action,edition,revision,text,confirm])).rows[0].v;
  const read=async(slug=null)=>(await db.query('select public.get_environment_reports($1) v',[slug])).rows[0].v;
  await seed(snapshot,one);
  for(const who of [null,ids.b,'guest']){
    await claim(who==='guest'?ids.a:who);
    if(who==='guest')await db.exec(`select set_config('request.jwt.claims','{"is_anonymous":true}',false)`);
    for(const action of ['list','create','read','save','publish','stop'])await assert.rejects(manage(action),/admin_required|permission denied/);
    await assert.rejects(db.exec('select * from private.environment_reports'),/permission denied/);
    assert.deepEqual(await read(),[]);
  }
  await claim(ids.a);
  const draft=await manage('create');
  assert.equal((await manage('create')).slug,draft.slug);
  assert.equal(await read(draft.slug),null);
  assert.equal(draft.facts.total,observations.length);
  assert.equal(draft.facts.tiers.length,6);
  const eligible=snapshot.weekly.decks;
  for(const [key,metric] of [['encounters','encounterRate'],['wins','winRate']]){
    const ranks=[...eligible].sort((a,b)=>b[metric]-a[metric]||
      (key==='wins'?snapshot.decks.find(d=>d.deckId===b.deckId).registrations-snapshot.decks.find(d=>d.deckId===a.deckId).registrations:0)||a.deckId.localeCompare(b.deckId)).slice(0,5);
    assert.deepEqual(draft.facts[key],ranks.map(d=>({name:catalog.find(c=>c.id===d.deckId).name,rate:Number(d[metric].toFixed(1))})));
  }
  const copy={title:'第1号',summary:'確定した対象を確認',overview:'<script>synthetic</script>',highlights:''};
  let item=await manage('save',one,draft.revision,copy);
  await assert.rejects(manage('publish',one,item.revision),/承認/);
  await assert.rejects(manage('publish',one,draft.revision,null,true),/更新/);
  item=await manage('publish',one,item.revision,null,true);
  const first=await read(item.slug);
  assert.deepEqual(first.facts,draft.facts);
  assert.ok(!JSON.stringify(first).includes('管理者のみ'));
  item=await manage('save',one,item.revision,{...copy,title:'訂正版'});
  assert.deepEqual(await read(item.slug),first);
  item=await manage('publish',one,item.revision,null,true);
  assert.equal((await read(item.slug)).title,'訂正版');
  assert.equal((await read(item.slug)).publishedAt,first.publishedAt);
  const past=structuredClone(snapshot);past.snapshotId=uuid(903);past.asOf='2026-01-08T00:01:00.000Z';
  await seed(past,next);
  await db.exec('reset role');
  await db.query('update public.environments set allow_match_input=(id=$1)',[ids.env2]);
  await claim(ids.a);
  assert.equal((await read())[0].title,'訂正版');
  let other=await manage('create',next);
  other=await manage('save',next,other.revision,copy);
  await assert.rejects(manage('publish',next,other.revision,null,true),/期間が重なり/);
  item=await manage('stop',one,item.revision,null,true);
  assert.equal(await read(item.slug),null);
  await assert.rejects(manage('publish',next,other.revision,null,true),/期間が重なり/);
  await db.exec('reset role');
  await db.exec('update public.environment_review_member_releases set active=false,payload=null,edition=gen_random_uuid()');
  await claim(ids.a);
  assert.equal((await manage('read',next)).revoked,true);
  await assert.rejects(manage('publish',next,other.revision,null,true),/元版が停止/);
  assert.ok((await manage('read')).history.some(h=>h.action==='stop'));
  // Recreate a nonoverlapping later report, publish and test the actual source-stop path.
  const later=structuredClone(snapshot); later.snapshotId=uuid(904); later.asOf='2026-01-16T00:00:00.000Z';
  later.weekly.start='2026-01-09T00:00:00.000Z';
  later.weekly.reportEvidence.decks.find(d=>d.deckId===catalog[5].id).opponentContributors=2;
  await seed(later,uuid(905));
  let safe=await manage('create',uuid(905));
  assert.deepEqual(safe.facts.encounters,[]);
  safe=await manage('save',uuid(905),safe.revision,copy);
  safe=await manage('publish',uuid(905),safe.revision,null,true);
  await db.exec('reset role');
  await db.exec('update public.environment_review_member_releases set active=false,payload=null,edition=gen_random_uuid()');
  await claim(null);
  assert.deepEqual(await read(),[]);assert.equal(await read(safe.slug),null);
  const last=structuredClone(later);last.snapshotId=uuid(906);last.asOf='2026-01-24T00:00:00.000Z';last.weekly.start=later.asOf;
  const lastEdition=uuid(907);
  await seed(last,lastEdition);
  let archived=await manage('create',lastEdition);
  archived=await manage('save',lastEdition,archived.revision,copy);
  archived=await manage('publish',lastEdition,archived.revision,null,true);
  await db.exec('reset role');
  await db.query('insert into public.environment_review_publications(environment_id,run_id,as_of,published_at,payload) values($1,$2,$3,$3,$4)',[ids.env,last.snapshotId,last.asOf,release]);
  await db.query('delete from public.environment_review_publications where environment_id=$1',[ids.env]);
  await claim(null);
  assert.equal(await read(archived.slug),null);
});

test('three adjacent weekly reports coexist; even one millisecond of overlap is rejected', async t => {
  const migration = '20261205111514_environment_reports.sql';
  const functions = async db => (await db.query(`select p.oid::regprocedure::text as signature,
    pg_get_functiondef(p.oid) as definition, p.proacl::text as grants
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('public','private') and p.prokind='f' order by signature`)).rows;
  let existing;
  const {db, ids, claim} = await setup({
    beforeMigration:async (db, file) => { if (file === migration) existing = await functions(db); },
    afterMigration:async (db, file) => {
      if (file !== migration) return;
      const signatures = new Set(existing.map(f => f.signature));
      assert.ok(signatures.size > 0);
      assert.equal(signatures.has('get_environment_reports(text)'), false);
      assert.deepEqual((await functions(db)).filter(f => signatures.has(f.signature)), existing);
    }
  });
  t.after(() => db.close());
  const day = 86400000;
  const origin = Date.parse('2026-01-01T00:00:00+09:00');
  const iso = ms => new Date(ms).toISOString();
  const catalog = [ids.arch, ids.arch2].map((id, i) => ({
    id, name: '合成デッキ' + i, class_name: 'エルフ', is_active: true, is_other: false
  }));
  // One group exactly on each weekly boundary. Its members belong only to the next week.
  const games = [12,15,18,21].flatMap((count, week) => Array.from({length:count}, (_, i) => ({
    at:origin + week*7*day, user:'synthetic-' + i%3, my:ids.arch, opp:ids.arch2,
    total:1, wins:i%2, rank:'unranked', turn:'first'
  })));
  let edition = null;
  async function createDraft(cutoff) {
    const asOf = iso(cutoff);
    const rows = games.filter(g => g.at < cutoff).map(({at, ...row}) => ({
      ...row, day:iso(at).slice(0,10), window:at >= cutoff-3*day ? 3 : at >= cutoff-7*day ? 7 : 0
    }));
    const snapshot = buildPeriodSnapshot({environmentId:ids.env, environmentName:'同一環境',
      environmentStart:iso(origin), asOf}, catalog, rows, randomUUID());
    await claim(ids.a);
    await db.query("select public.environment_review_create($1,$2,$3,$4,'manual')",
      [snapshot.snapshotId, ids.env, asOf, snapshot]);
    const payload = {snapshot:memberSnapshot(snapshot), evaluation:{overview:{facts:'合成評価'},
      decks:catalog.map(d => ({deckId:d.id,tier:2})), pairs:[]}, previousTiers:{}};
    await db.exec('reset role');
    await db.query(`insert into public.environment_review_publications values($1,$2,$3,$3,$4)
      on conflict(environment_id) do update set run_id=excluded.run_id, as_of=excluded.as_of,
      published_at=excluded.published_at,payload=excluded.payload`, [ids.env,snapshot.snapshotId,asOf,payload]);
    await claim(ids.a);
    await db.query("select public.environment_review_member_action($1,$2,$3,$4,'member_publish')",
      [ids.env,snapshot.snapshotId,asOf,edition]);
    edition = (await db.query('select edition from public.environment_review_member_releases where environment_id=$1',[ids.env])).rows[0].edition;
    const draft = (await db.query("select public.manage_environment_report($1,'create',$2) r",[ids.env,edition])).rows[0].r;
    const copy = {title:'週次 '+asOf,summary:'週次概要',overview:'期間内の登録戦績を集計',highlights:''};
    return (await db.query("select public.manage_environment_report($1,'save',$2,$3,$4) r",
      [ids.env,edition,draft.revision,copy])).rows[0].r;
  }
  const publish = draft => db.query("select public.manage_environment_report($1,'publish',$2,$3,null,true)",
    [ids.env,draft.edition,draft.revision]);
  const slugs = [];
  for (const [week,count] of [12,15,18].entries()) {
    const cutoff = origin+(week+1)*7*day;
    const draft = await createDraft(cutoff);
    assert.equal(draft.facts.start,iso(cutoff-7*day));
    assert.equal(draft.facts.end,iso(cutoff));
    assert.equal(draft.facts.total,count);
    await publish(draft);
    slugs.unshift(draft.slug);
    await claim(null);
    const list = (await db.query('select public.get_environment_reports() r')).rows[0].r;
    assert.deepEqual(list.map(r => r.slug),slugs);
  }
  const overlapping = await createDraft(origin+28*day-1);
  assert.equal(overlapping.facts.start,iso(origin+21*day-1));
  await assert.rejects(publish(overlapping),/期間が重なり/);
  await claim(null);
  assert.equal((await db.query('select public.get_environment_reports($1) r',[overlapping.slug])).rows[0].r,null);
});
