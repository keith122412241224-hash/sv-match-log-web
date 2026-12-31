/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setup, ids } = require("./match-mutations-db.cjs");
const { parseEnvironmentDashboardV4, buildEnvironmentViewV4 } = require("../src/lib/environment-dashboard-v4");
const { RANK_ATOMS } = require("../src/lib/rank-selection");

test("other decks count in the population, but do not occupy public ranking slots", async t => {
  const { db, claim } = await setup();
  t.after(() => db.close());
  const third = "00000000-0000-4000-8000-000000000003";
  const users = [ids.a, ids.b, third];
  await db.query("insert into auth.users(id) values($1)", [third]);
  await db.exec("delete from public.matches");
  await db.query("update public.environments set allow_match_input=(id=$1), created_at=now()-interval '400 hours'", [ids.env]);
  await db.exec(`
    insert into public.deck_archetypes(name,class_name,is_other) values
      ('その他ウィッチ','ウィッチ',true),('その他エルフ','エルフ',true),
      ('デッキC','ドラゴン',false),('デッキD','ネメシス',false),('デッキE','ビショップ',false)
  `);
  // Opponents: the leading 35% is Other. A loses those 35 as the pilot but
  // wins 15 as the opponent. Every ordinary deck qualifies for both TOP5s.
  const seed = async (otherOnly = false) => {
    await db.query(`
      with windows(age,counts) as (values
        (168,array[35,15,14,13,12,11]),(336,array[10,20,19,18,17,16])
      ), series as (
        select age, n, i, (array['その他ウィッチ','デッキA','デッキB','デッキC','デッキD','デッキE'])[n] as name
        from windows, generate_subscripts(counts,1) n, generate_series(1,counts[n]) i
      )
      insert into public.matches(user_id,environment_id,my_deck_id,opponent_deck_id,
        my_archetype_id,opponent_archetype_id,result,turn_order,played_at)
      select ($1::uuid[])[1 + i%3], $2, $3, $4, a.id, b.id, 'lose', 'first',
             date_bin(interval '30 minutes',now(),timestamptz 'epoch') - age * interval '1 hour'
      from series
      join public.deck_archetypes a on a.name=case when n=1 and not $5 then 'デッキA' else 'その他エルフ' end
      join public.deck_archetypes b on b.name=case when $5 then 'その他ウィッチ' else series.name end
    `, [users, ids.env, ids.deck, ids.deck2, otherOnly]);
  };
  const read = async user => {
    await claim(user);
    return (await db.query(`select public.get_current_public_encounters($1) as top,
      public.get_current_public_meta() as meta`, [ids.env])).rows[0];
  };
  const reset = () => db.exec("reset role; delete from public.matches; truncate private.public_meta_cache,private.public_encounter_cache");
  const names = ["デッキA", "デッキB", "デッキC", "デッキD", "デッキE"];
  const rate = (count, total) => count / total * 100;
  await seed();
  const { top, meta } = await read(null);
  await t.test("anonymous TOP3, TOP5 and seven chart samples preserve all denominators", () => {
    assert.equal(top.totalMatches, 100);
    assert.equal(meta.totalMatches, 100);
    assert.deepEqual(top.decks, names.slice(0,3).map((name,i) => ({name, encounterRate:rate(15-i,100)})));
    assert.deepEqual(meta.encounters, names.map((name,i) => ({name, rate:rate(15-i,100)})));
    assert.deepEqual(meta.trends.history, names.map((_,i) => Array(7).fill(15-i)));
    assert.deepEqual(meta.trends.comparison.increases, []);
    assert.equal(meta.trends.comparison.decreases.length, 3);
    assert.ok(meta.trends.comparison.decreases.every(d => d.previousRate - d.currentRate === 5));
    assert.doesNotMatch(JSON.stringify({top,meta}), /その他|user_id|contributors/);
  });
  await t.test("direct and reversed wins count for the ordinary side, including under member and admin roles", async () => {
    assert.equal(meta.wins.length, 5);
    assert.equal(meta.wins.find(d => d.name === "デッキA").rate, 30);
    for (const user of [ids.b,ids.a]) {
      assert.deepEqual(await read(user), {top, meta});
      const {rows} = await db.query("select public.get_environment_dashboard_aggregates_v4($1,'7d') as data", [ids.env]);
      const raw = parseEnvironmentDashboardV4(rows[0].data, {environment:ids.env,period:"7d",ranks:RANK_ATOMS});
      assert.equal(raw.current.total.totalMatches, 100);
      assert.equal(raw.decks.find(d => d.name === "その他ウィッチ").current.encounter.count, 35);
      const view = buildEnvironmentViewV4(raw);
      assert.deepEqual(meta.encounters, view.encounters.map(d => ({name:d.name, rate:d.encounterRate})));
      assert.deepEqual(meta.wins, view.wins.map(d => ({name:d.name, rate:d.winRate})));
      assert.deepEqual(view.increases, []);
      assert.equal(view.decreases.length, 3);
    }
  });
  await t.test("a private standard rank still suppresses its suffix after Other is excluded", async () => {
    await db.exec("reset role; truncate private.public_meta_cache,private.public_encounter_cache");
    await db.query("update public.matches set user_id=$1 where opponent_archetype_id=$2",[ids.a,ids.arch]);
    const {meta} = await read(null);
    assert.deepEqual(meta.encounters, []);
    assert.deepEqual(meta.trends.history, []);
  });
  await t.test("other against other counts once but produces no published candidates", async () => {
    await reset();
    await seed(true);
    const {top,meta} = await read(null);
    assert.equal(top, null);
    assert.equal(meta.totalMatches, 100);
    assert.deepEqual(meta.encounters, []);
    assert.deepEqual(meta.wins, []);
    assert.deepEqual(meta.trends.history, []);
    assert.deepEqual(meta.trends.comparison.increases, []);
    assert.deepEqual(meta.trends.comparison.decreases, []);
  });
});
