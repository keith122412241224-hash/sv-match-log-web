/* eslint-disable @typescript-eslint/no-require-imports */
// In-memory PostgreSQL only. Run from the repository root.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
process.env.PGLITE_MODULE ||= path.resolve('build/migration-step2-baseline/tools/node_modules/@electric-sql/pglite');
require('./register.cjs');
const h = require('./period-report-environment-db.cjs');
const { buildEnvironmentViewV4, parseEnvironmentDashboardV4 } = require('../src/lib/environment-dashboard-v4');
const { initialDashboardPeriod } = require('../src/lib/environment-dashboard-period');
const { RANK_ATOMS } = require('../src/lib/rank-selection');
const { getPublicEncounterSnapshot } = require('../src/lib/public-encounter-snapshot');
const server = require('../src/lib/supabase/server');
const migrations = 'supabase/migrations/';
const read = name => fs.readFileSync(migrations + name, 'utf8');

test('approved matchup matrix uses only frozen pair evidence for the current release', async t => {
  const {db, ids, claim} = await require('./match-mutations-db.cjs').setup();
  t.after(() => db.close());
  await db.query('update public.environments set allow_match_input=(id=$1)', [ids.env]);
  const run = h.uuid(800), asOf = '2025-12-01T12:00:00Z';
  const decks = Array.from({length:10}, (_,i) => ({deckId:h.uuid(500+i), name:'Deck '+i,
    className:'エルフ', encounterRate:[21,26,24,19,18,17,16,15,15,null][i]}));
  const major = [...decks].reverse().sort((a,b) => (b.encounterRate ?? -1) - (a.encounterRate ?? -1)
    || a.deckId.localeCompare(b.deckId)).slice(0,8);
  const pairs=[], ratings=[], frozen=[], expected=[];
  for (let i=0;i<decks.length;i++) for (let j=i+1;j<decks.length;j++) {
    const k=pairs.length, pair={a:decks[i].deckId,b:decks[j].deckId};
    const count=k===2?9:10, contributors=k===3?2:3, rating=k===4?null:(k%5)-2;
    pairs.push({...pair,count,winRate:73});
    ratings.push({...pair,rating,reason:'PRIVATE_REASON'});
    const evidence={...pair,count:k===5?count+1:count,contributors:k===6?undefined:contributors};
    if (k!==7) frozen.push(evidence);
    if (k===9) frozen.push(evidence);
    const a=major.findIndex(d=>d.deckId===pair.a), b=major.findIndex(d=>d.deckId===pair.b);
    if (a>=0 && b>=0 && ![2,3,4,5,6,7,9].includes(k)) expected.push({a,b,rating});
  }
  const snapshot={environmentId:ids.env,environmentName:'確定版',periodStart:'2025-11-01T00:00:00Z',asOf,decks:[...decks].reverse(),pairs};
  const raw={...snapshot,snapshotId:run,pairs:frozen};
  const payload={snapshot,evaluation:{decks:[],pairs:ratings}};
  const call=async ()=>(await db.query('select public.get_current_public_environment_matchups() as v')).rows[0].v;
  await db.query('insert into public.environment_review_runs (id,environment_id,as_of,snapshot,mode) values ($1,$2,$3,$4,\'manual\')',
    [run,ids.env,asOf,raw]);
  assert.equal(await call(),null);
  await db.query('insert into public.environment_review_member_releases values ($1,$2,$3,now(),now(),gen_random_uuid(),true,$4)',
    [ids.env,run,asOf,payload]);
  for (const role of ['anonymous','guest','member','admin']) {
    await claim(role==='anonymous'?null:role==='admin'?ids.a:ids.b);
    if (role==='guest') await db.exec(`select set_config('request.jwt.claims','{"is_anonymous":true}',false)`);
    const result=await call();
    assert.deepEqual(Object.keys(result).sort(),['decks','environmentName','pairs','periodEnd','periodStart','publishedAt']);
    assert.deepEqual(result.decks,major.map(({name,className})=>({name,className})));
    assert.deepEqual(result.pairs,[...expected].sort((x,y)=>x.a-y.a || x.b-y.b));
    if (role==='anonymous') await assert.rejects(db.exec('select payload from public.environment_review_member_releases'),/permission denied/);
    if (role==='guest') assert.equal((await db.query('select payload from public.environment_review_member_releases')).rows.length,0);
  }
  await db.exec('reset role');
  const update = p=>db.query('update public.environment_review_member_releases set payload=$1 where environment_id=$2',[p,ids.env]);
  const replaced=structuredClone(payload); replaced.evaluation.pairs[0].rating=2;
  await update(replaced);
  assert.equal((await call()).pairs.find(p=>p.a===2 && p.b===0).rating,2);
  replaced.snapshot.periodStart='2025-11-02T00:00:00Z';
  await update(replaced); assert.equal(await call(),null);
  await update(payload);
  await db.query('update public.environments set allow_match_input=(id=$1)',[ids.env2]);
  assert.equal(await call(),null);
  await db.query('update public.environments set allow_match_input=(id=$1)',[ids.env]);
  await db.exec('update public.environment_review_member_releases set active=false,payload=null');
  assert.equal(await call(),null);
});

test('public encounters match member rankings, cache boundaries and anonymous permissions', async t => {
  const db = await h.createDb();
  t.after(() => db.close());
  const schedule = read('20260928060000_environment_match_input_schedule.sql');
  await db.exec(schedule.slice(schedule.indexOf('create function public.is_match_input_window_open'), schedule.indexOf('-- Close the race')));
  await db.exec(read('20261010042525_environment_dashboard_v4.sql'));
  await db.exec('revoke usage on schema private from anon');
  await db.exec(read('20261126105932_public_encounter_top3.sql'));
  const ids = [200, 201, 202, 203].map(h.uuid);
  for (const id of ids.slice(2)) await db.query("insert into public.deck_archetypes values ($1::uuid,($1::uuid)::text,'エルフ',false)", [id]);
  const owner = () => db.exec('reset role');
  const anon = () => h.identity(db, null, 'anon');
  const expire = async () => {
    await owner();
    await db.exec("update private.public_encounter_cache set refreshed_at = refreshed_at - interval '5 minutes'");
  };
  const call = async (id = h.NEW) => (await db.query('select public.get_current_public_encounters($1) as data', [id])).rows[0].data;
  const member = async period => {
    await h.identity(db, h.MEMBER);
    const raw = (await db.query("select public.get_environment_dashboard_aggregates_v4($1,$2) as data", [h.NEW, period])).rows[0].data;
    return parseEnvironmentDashboardV4(raw, { environment:h.NEW, period, ranks:RANK_ATOMS });
  };
  const through = (await member('7d')).current.end;
  const beforeEnd = new Date(Date.parse(through)-1000).toISOString();
  const beforeStart = new Date(Date.parse(through)-7*86400000-1000).toISOString();
  const row = (id, extras) => h.row({played_at:beforeEnd, opponent_archetype_id:id, ...extras});
  const compare = async (period, expectedRows) => {
    const data = await member(period);
    const ranking = buildEnvironmentViewV4(data).encounters.slice(0,3).map(({name, encounterRate}) => ({name, encounterRate}));
    await anon();
    const pub = await call();
    assert.equal(ranking.length,expectedRows);
    if (!ranking.length) { assert.equal(pub,null); return; }
    assert.deepEqual(Object.keys(pub).sort(), ['decks','environmentName','periodEnd','periodStart','totalMatches','updatedAt']);
    assert.equal(pub.environmentName,h.environments[0].name);
    assert.deepEqual(pub.decks,ranking);
    assert.equal(pub.totalMatches,data.current.total.totalMatches);
    assert.equal(pub.periodStart, data.current.start);
    assert.equal(pub.periodEnd, data.current.end);
    assert.ok(Number.isFinite(Date.parse(pub.updatedAt)));
    return pub;
  };
  await t.test('no registrations or only unclassified opponents', async () => {
    await compare('7d',0);
    await h.seed(db,[row(null)]); await expire(); await compare('7d',0);
  });
  await t.test('one and two decks, cache hits and refresh on expiry', async () => {
    await h.seed(db,[row(ids[0]),row(null)]); await anon();
    assert.equal(await call(),null); // cached empty response
    await expire(); const one = await compare('7d',1);
    await h.seed(db,[row(ids[0]),row(ids[1]),row(null)]); await anon();
    assert.deepEqual(await call(),one);
    await expire(); await compare('7d',2);
  });
  await t.test('all ranks, ties at the third slot, inactive archetypes, denominators and boundaries', async () => {
    const rows = h.ranks.map((rank,i) => row(ids[i%4],rank));
    rows.push(row(null),row(ids[3],{played_at:through}),row(ids[1],{played_at:beforeStart}),
      row(ids[0],{environment_id:h.OLD}),row(null,{played_at:new Date(Date.parse(through)-7*86400000).toISOString()}));
    await h.seed(db,rows); await expire();
    const ranked = await compare(initialDashboardPeriod(undefined,null),3);
    assert.equal(ranked.totalMatches,19);
    await owner();
    await db.query('update public.environments set dashboard_end_at=$1 where id=$2',[through,h.NEW]);
    const all = await compare(initialDashboardPeriod(undefined,through),3);
    assert.equal(all.totalMatches,20);
    assert.equal(all.periodStart,null);
  });
  await t.test('failed aggregation rolls back the cache claim and the next request can recover', async () => {
    await expire();
    await db.exec('begin');
    try {
      await db.exec('alter table public.matches rename to temporarily_unavailable_matches');
      await db.exec('savepoint before_refresh');
      await anon();
      await assert.rejects(() => call(),{code:'42P01'});
      await db.exec('rollback to savepoint before_refresh');
      const {rows} = await db.query("select refreshed_at <= now() - interval '5 minutes' as expired from private.public_encounter_cache where environment_id=$1",[h.NEW]);
      assert.equal(rows[0].expired,true);
    } finally {
      await db.exec('rollback');
    }
    await compare('all',3);
  });
  await t.test('old environment cannot be queried or reused across a scheduled switch', async () => {
    await owner();
    await db.query("update public.environments set match_input_end_at=now() where id=$1",[h.NEW]);
    await db.query("update public.environments set allow_match_input=true,match_input_start_at=now() where id=$1",[h.EMPTY]);
    await anon(); assert.equal(await call(h.NEW),null); assert.equal(await call(h.EMPTY),null);
    await owner();
    await db.exec('update public.environments set allow_match_input=false');
    await anon(); assert.equal(await call(h.NEW),null);
  });
  await t.test('anonymous SQL role has only the public projection; member RPC and raw rows remain restricted', async () => {
    await anon();
    for (const sql of ["select public.get_environment_dashboard_aggregates_v4($1,'7d')",
      "select private.get_environment_dashboard_aggregates_v4($1,'7d')"]) {
      await assert.rejects(() => db.query(sql,[h.NEW]),{code:'42501'});
    }
    for (const sql of ['select * from private.public_encounter_cache','select * from public.matches'])
      await assert.rejects(() => db.exec(sql),{code:'42501'});
  });
  await t.test('component loader fails closed on RPC errors, invalid payloads or environment changes', async t => {
    const environment = h.environments[0];
    let response;
    t.mock.method(server,'createSupabaseServerClient',async () => ({rpc:async (name,args) => {
      assert.equal(name,'get_current_public_encounters');
      assert.deepEqual(args,{p_expected_environment_id:environment.id});
      if (response instanceof Error) throw response;
      return response;
    }}));
    const valid = {environmentName:environment.name,periodStart:null,periodEnd:through,updatedAt:through,totalMatches:2,decks:[{name:'A',encounterRate:50}]};
    response={data:valid,error:null};
    assert.deepEqual((await getPublicEncounterSnapshot(environment)).decks,valid.decks);
    for (response of [new Error('connection unavailable'),{error:{code:'57014'},data:valid},
      {data:{...valid,environmentName:'previous'}},{data:{...valid,decks:[]}}, {data:null}])
      assert.equal(await getPublicEncounterSnapshot(environment),null);
  });
});

test('public and member counts cover the effective environment period', async t => {
  // Freeze PostgreSQL's clock in the WASM fixture. All application migrations,
  // input triggers, cache reads and role checks run with their real definitions.
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-01T05:38:00Z') });
  const { db, ids, claim } = await require('./match-mutations-db.cjs').setup();
  t.after(() => db.close());
  // Exercise PostgreSQL's session zone too when the regression runs under TZ.
  await db.query("select set_config('TimeZone',$1,false)", [process.env.TZ || 'UTC']);
  const opening = '2026-11-26T08:00:00Z';
  const end = '2026-12-01T05:30:00Z';
  await db.exec('delete from public.matches');
  await db.query(`update public.environments set start_date='2026-11-26',
    match_input_start_at=$1, created_at='2026-11-25T00:00Z' where id=$2`, [opening, ids.env]);
  await db.query("update public.environments set created_at='2026-11-01T00:00Z' where id=$1", [ids.env2]);

  const member = async (period, user = ids.b) => {
    await claim(user);
    const { rows } = await db.query('select public.get_environment_dashboard_aggregates_v4($1,$2) as data', [ids.env, period]);
    return parseEnvironmentDashboardV4(rows[0].data, { environment: ids.env, period, ranks: RANK_ATOMS });
  };
  const publicSnapshot = async () => {
    await claim(null);
    return (await db.query('select public.get_current_public_encounters($1) as data', [ids.env])).rows[0].data;
  };
  const insert = async (time, result, env = ids.env, reversed = false) => {
    await claim(ids.a);
    const [pilot, opponent] = reversed ? [ids.arch2, ids.arch] : [ids.arch, ids.arch2];
    await db.query(`insert into public.matches
      (user_id,environment_id,my_deck_id,opponent_deck_id,my_archetype_id,opponent_archetype_id,result,turn_order,played_at)
      values ($1,$2,$3,$4,$5,$6,$7,'first',$8)`, [ids.a, env, ids.deck, ids.deck2, pilot, opponent, result, time]);
  };

  await t.test('overlap with zero matches', async () => {
    const { current } = await member('7d');
    assert.equal(current.total.status, 'no_data');
    assert.ok(Date.parse(current.start) < Date.parse(current.end));
    assert.equal(await publicSnapshot(), null);
  });
  // Keep the cached empty projection until the normal refresh interval expires.
  t.mock.timers.tick(5 * 60 * 1000);
  for (const time of [opening, '2026-11-26T14:59:59.999999Z', '2026-11-26T15:00Z',
    '2026-11-27T00:00Z', '2026-11-28T00:00Z', '2026-11-29T00:00Z',
    '2026-11-30T05:30Z', '2026-11-30T12:00Z']) await insert(time, 'win');
  await insert('2026-12-01T00:00Z', 'lose');
  await insert('2026-12-01T05:29:59.999999Z', 'lose');
  await insert(end, 'win'); // exclusive cutoff
  await insert(opening, 'win', ids.env2); // different ID, same timestamp
  await insert('2026-11-25T23:00Z', 'lose');
  await insert('2026-11-26T07:59:59.999999Z', 'win', ids.env, true);

  await t.test('one day entirely inside the environment, including the lower endpoint', async () => {
    assert.equal((await member('24h')).current.total.totalMatches, 4);
  });
  async function renderPublicCard(t) {
    await db.exec('reset role');
    const { rows } = await db.query('select to_jsonb(e) as env from public.environments e where id=$1', [ids.env]);
    const snapshot = await publicSnapshot();
    t.mock.method(require('../src/lib/data'), 'getInputEnabledEnvironments', async () => [rows[0].env]);
    t.mock.method(server, 'createSupabaseServerClient', async () => ({ rpc: async () => ({ data: snapshot, error: null }) }));
    const cssLoader = require.extensions['.css'];
    require.extensions['.css'] = module => { module.exports = {}; };
    t.after(() => {
      if (cssLoader) require.extensions['.css'] = cssLoader;
      else delete require.extensions['.css'];
    });
    const { PublicEncounterCard } = require('../src/components/environment/PublicEncounterCard');
    const { renderToReadableStream } = require('react-dom/server');
    const stream = await renderToReadableStream(require('react').createElement(PublicEncounterCard));
    await stream.allReady;
    return new Response(stream).text();
  }
  await t.test('public card shows the effective JST timestamps for the selected environment', async t => {
    const markup = await renderPublicCard(t);
    const times = [...markup.matchAll(/<time [^>]*>([^<]+)<\/time>/g)].map(match => match[1]);
    assert.deepEqual(times.slice(0, 2), ['2026/11/26 17:00', '2026/12/01 14:30']);
  });
  await t.test('anonymous TOP3 counts only the ten matches at or after the opening', async () => {
    const snapshot = await publicSnapshot();
    assert.deepEqual({ matches: snapshot.totalMatches, topRate: snapshot.decks[0].encounterRate },
      { matches: 10, topRate: 100 });
  });
  await t.test('member and administrator see the same ten eligible matches', async () => {
    const ordinary = await member('7d');
    const admin = await member('7d', ids.a);
    assert.deepEqual(admin.current, ordinary.current);
    const a = buildEnvironmentViewV4(ordinary).rows.find(row => row.key === ids.arch);
    assert.deepEqual({ matches: ordinary.current.total.totalMatches, winRate: a.winRate },
      { matches: 10, winRate: 80 });
  });
  await t.test('old cache keys miss even inside the existing five-minute TTL', async () => {
    await db.exec('reset role');
    await db.query(`update private.public_encounter_cache set period_start='2026-11-24T05:30Z',
      snapshot=jsonb_set(snapshot,'{totalMatches}','12') where environment_id=$1`, [ids.env]);
    const fresh = await publicSnapshot();
    assert.equal(fresh.totalMatches, 10);
    assert.equal(Date.parse(fresh.periodStart), Date.parse(opening));
    assert.deepEqual(await publicSnapshot(), fresh);
  });
  await t.test('both comparison windows use their own intersection', async () => {
    const week = await member('7d');
    assert.equal(week.comparison, 'partial_period');
    assert.equal(week.previous.start, week.previous.end);
    assert.equal(week.previous.total.status, 'no_data');
    const three = await member('3d');
    assert.equal(three.comparison, 'partial_period');
    assert.equal(Date.parse(three.previous.start), Date.parse(opening));
    assert.equal(three.previous.end, three.current.start);
    assert.ok(three.previous.total.totalMatches > 0);
    assert.ok(buildEnvironmentViewV4(three).rows.every(row => row.trend === null));
    assert.equal((await member('24h')).comparison, 'previous_period');
  });
  await t.test('OBS and creator fetch the dashboard interval and persist the actual matchup period', async t => {
    const dashboard = await member('7d', ids.a);
    const selection = { environment: ids.env, period: '7d', ranks: RANK_ATOMS };
    const { getCreatorMatchups } = require('../src/lib/creator/matchup-server');
    const { withAutomaticData } = require('../src/lib/creator/matchup-data');
    const { newCorrelationDocument, parseCorrelation } = require('../src/lib/creator/correlation');
    const { getObsEnvironmentMatchups } = require('../src/lib/obs-environment-matchups');
    const { analysis } = require('./obs-matchups-db.cjs');
    const images = [ids.arch, ids.arch2].map(id => ({ id, archetype_id: id }));
    const client = {
      from: name => {
        assert.equal(name, 'creator_images');
        return { select: () => ({ in: () => ({ data: images }) }) };
      },
      rpc: async (name, args) => {
        if (name === 'get_environment_dashboard_aggregates_v4') return { data: dashboard };
        assert.equal(name, 'get_analysis_aggregates_v3_exclusive');
        assert.equal(args.p_environment_id, ids.env);
        assert.equal(Date.parse(args.p_played_from), Date.parse(opening));
        assert.equal(Date.parse(args.p_played_to), Date.parse(end));
        assert.deepEqual(args.p_rank_filters, RANK_ATOMS);
        assert.equal(args.p_include_reversed, true);
        return { data: await analysis(db, dashboard, { combined: true }) };
      }
    };
    t.mock.method(server, 'createSupabaseServerClient', async () => client);
    const obs = await getObsEnvironmentMatchups(dashboard);
    assert.deepEqual(obs.map(row => row.myDeck.id), [ids.arch2]); // Only B was encountered.
    const data = await getCreatorMatchups(client, selection, images.map(i => i.id));
    const doc = { ...newCorrelationDocument(), dataSelection: selection,
      nodes: images.map((image, i) => ({ id: image.id, imageId: image.id, x: i * 100, y: 0, width: 80, height: 80 })) };
    const edge = withAutomaticData(doc, { id: ids.match, origin: 'manual', label: '有利', visible: true,
      sourceNodeId: ids.arch, targetNodeId: ids.arch2 }, data);
    assert.deepEqual([edge.matchCount, edge.winRate], [10, 80]);
    assert.equal(dashboard.decks.find(d => d.key === ids.arch).current.winrate.wins, 8);
    for (const image of images) {
      await db.query('insert into public.creator_images(id,name,object_path,archetype_id) values ($1,$2,$3,$4)',
        [image.id, 'Test', image.id + '.png', image.archetype_id]);
    }
    const parsed = parseCorrelation({ ...doc, edges: [edge] });
    await db.query('insert into public.creator_correlations(id,document) values ($1,$2)', [ids.env, parsed]);
    const stored = (await db.query('select document from public.creator_correlations where id=$1', [ids.env])).rows[0].document;
    const saved = parseCorrelation(stored).edges[0].dataSnapshot;
    assert.equal(saved.effective, true);
    assert.equal(saved.start, dashboard.current.start);
    assert.equal(saved.end, dashboard.current.end);
  });
  await t.test('finished environment excludes the cutoff and later matches', async () => {
    await db.exec('reset role');
    await db.query("update public.environments set dashboard_end_at='2026-11-30T05:30Z' where id=$1", [ids.env]);
    const all = await member('all');
    assert.equal(all.endSource, 'configured');
    assert.equal(all.current.total.totalMatches, 6);
  });
  await t.test('a fixed window starting exactly at the opening', async () => {
    await db.exec('reset role');
    await db.query("update public.environments set dashboard_end_at='2026-11-27T08:00Z' where id=$1", [ids.env]);
    const day = await member('24h');
    assert.equal(Date.parse(day.current.start), Date.parse(opening));
    assert.equal(day.current.total.totalMatches, 4);
  });
  await t.test('a window ending at the opening has no overlap', async t => {
    await db.exec('reset role');
    await db.query('update public.environments set dashboard_end_at=$1 where id=$2', [opening, ids.env]);
    const { current } = await member('7d');
    assert.equal(current.total.status, 'no_data');
    assert.equal(current.start, current.end);
    const markup = await renderPublicCard(t);
    assert.ok(markup.includes('現在表示できる集計データはありません。'));
    assert.doesNotMatch(markup, /<time /);
    assert.equal(require('../src/lib/environment-dashboard-period').formatDashboardRange(current.start, current.end), '対象期間なし');
  });
  await t.test('a later reopening preserves the master opening date, falling back to creation when undated', async () => {
    await db.exec('reset role');
    await db.query("update public.environments set match_input_start_at='2026-11-29T08:00Z',dashboard_end_at=null where id=$1", [ids.env]);
    assert.equal(Date.parse((await member('all')).current.start), Date.parse('2026-11-25T15:00Z'));
    await db.exec('reset role');
    await db.query('update public.environments set start_date=null where id=$1', [ids.env]);
    assert.equal(Date.parse((await member('all')).current.start), Date.parse('2026-11-25T00:00Z'));
  });
});

test('public TOP5 keeps the member population and stops at the first private rank', async t => {
  t.mock.timers.enable({apis:['Date'], now: Date.parse('2026-09-30T01:37Z')});
  const db = await h.createDb();
  t.after(() => db.close());
  const schedule = read('20260928060000_environment_match_input_schedule.sql');
  await db.exec(schedule.slice(schedule.indexOf('create function public.is_match_input_window_open'), schedule.indexOf('-- Close the race')));
  for (const migration of ['20261010042525_environment_dashboard_v4.sql','20261126105932_public_encounter_top3.sql',
    '20261201070537_effective_environment_periods.sql','20261205051143_public_meta_rankings.sql']) await db.exec(read(migration));
  await db.exec('revoke usage on schema private from anon');
  const meta = async () => (await db.query('select public.get_current_public_meta() as data')).rows[0].data;
  const anon = () => h.identity(db, null, 'anon');
  const ids = Array.from({length:7}, (_, i) => h.uuid(200+i));
  for (const [i,id] of ids.slice(2).entries()) await db.query('insert into public.deck_archetypes values ($1,$2,$3,false)',[id,'合成デッキ'+i,'エルフ']);
  const start = h.environments[0].match_input_start_at;
  const users = [h.MEMBER,h.OTHER,h.ADMIN];
  const rows = ids.flatMap((deck, d) => Array.from({length:d === 6 ? 9 : 12}, (_, i) => h.row({
    user_id: users[i%3], played_at:start, my_archetype_id: i%4 === 0 ? deck : null,
    opponent_archetype_id:deck, result:i % 3 === 0 ? 'win' : 'lose', ...h.ranks[(i+d)%17]
  })));
  rows.push(h.row({played_at:start,my_archetype_id:null,opponent_archetype_id:null}));
  rows.push(h.row({played_at:'2026-09-29T07:59:59.999999Z'}),h.row({played_at:'2026-09-30T01:30Z'}),h.row({environment_id:h.OLD,played_at:start}));
  const refresh = async records => {
    await h.seed(db,records);
    t.mock.timers.tick(300001);
    await anon();
  };
  await anon();
  assert.deepEqual(await meta(), {environmentName:h.environments[0].name});
  await refresh(rows);
  const snapshot = await meta();
  assert.equal(snapshot.totalMatches,82);
  assert.deepEqual(Object.keys(snapshot).sort(), ['encounters','environmentName','periodEnd','periodStart','totalMatches','updatedAt','wins']);
  const old = (await db.query('select public.get_current_public_encounters($1) as data',[h.NEW])).rows[0].data;
  assert.deepEqual(snapshot.encounters.slice(0,3), old.decks.map(d=>({name:d.name,rate:d.encounterRate})));
  for (const user of [h.MEMBER,h.ADMIN]) {
    await h.identity(db,user);
    const raw=(await db.query("select public.get_environment_dashboard_aggregates_v4($1,'7d') as data",[h.NEW])).rows[0].data;
    const view=buildEnvironmentViewV4(parseEnvironmentDashboardV4(raw,{environment:h.NEW,period:'7d',ranks:RANK_ATOMS}));
    assert.deepEqual(snapshot.wins,view.wins.map(d=>({name:d.name,rate:d.winRate})));
    assert.deepEqual(snapshot.encounters,view.encounters.map(d=>({name:d.name,rate:d.encounterRate})));
    assert.equal(snapshot.wins.length,5);
    assert.deepEqual(await meta(),snapshot);
  }
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:h.MEMBER,is_anonymous:true})]);
  assert.deepEqual(await meta(),snapshot);
  await assert.rejects(db.query("select public.get_environment_dashboard_aggregates_v4($1,'7d')",[h.NEW]),{code:'42501'});
  await anon();
  await assert.rejects(db.exec('select * from private.public_meta_cache'),{code:'42501'});
  await assert.rejects(db.exec("select public.get_current_public_meta('7d')"),{code:'42883'});
  await h.seed(db,[]);
  assert.deepEqual(await meta(),snapshot); // warm cache, even for a different role
  await refresh(rows.map(r=>({...r,user_id:h.MEMBER})));
  assert.deepEqual(await meta(),{environmentName:h.environments[0].name});
  await refresh(rows.map(r=>r.opponent_archetype_id === ids[0] ? {...r,user_id:h.MEMBER} : r));
  const limited=await meta();
  assert.deepEqual(limited.encounters,[]);
  assert.deepEqual(limited.wins,[]);
  await db.exec('reset role');
  await db.query('update public.environments set dashboard_end_at=$1 where id=$2',[start,h.NEW]);
  await anon();
  assert.deepEqual(await meta(),{environmentName:h.environments[0].name}); // empty intersection bypasses live cache
  await db.exec('reset role');
  await db.query('update public.environments set allow_match_input=(id=$1)',[h.EMPTY]);
  await anon();
  assert.deepEqual(await meta(),{environmentName:h.environments[2].name});
  t.mock.timers.tick(300001);
  await db.exec('reset role; alter table public.matches rename to unavailable_matches');
  await anon();
  await assert.rejects(meta(),{code:'42P01'});
  await db.exec('reset role; alter table public.unavailable_matches rename to matches');
  assert.deepEqual(await meta(),{environmentName:h.environments[2].name});
});
