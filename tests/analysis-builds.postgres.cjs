/* eslint-disable @typescript-eslint/no-require-imports */
// PGLITE_MODULE=<pinned pglite directory> node --require ./tests/register.cjs --test tests/analysis-builds.postgres.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setup, ids } = require("./match-mutations-db.cjs");
const { checkedBuildStats } = require("../src/lib/analysis-builds");
const { RANK_ATOMS } = require("../src/lib/rank-selection");

test("member build groups reconcile with direct v3/v4 above 1,000 matches and never include another member", async t => {
  const { db, claim } = await setup();
  t.after(() => db.close());
  const { a, b, env, env2, arch, arch2, deck, deck2 } = ids;
  const start = "2026-12-25T00:30:00.000Z", end = "2026-12-25T00:30:59.999Z";
  async function read({ environment = env, my = null, opp = null, result = null, turn = null,
    from = null, to = null, ranks = [...RANK_ATOMS] } = {}) {
    const args = [environment, my, opp, result, turn, from, to, ranks];
    const { rows: [row] } = await db.query("select public.get_my_build_stats($1,$2,$3,$4,$5,$6,$7,$8) as stats", args);
    const multi = my?.length > 1 || opp?.length > 1;
    const { rows: [all] } = await db.query(`select public.get_analysis_aggregates_v${multi ? 4 : 3}(
      $1, false, false, true, $2, $3, $4, $5, $6, $7, null, $8) as data`,
      multi ? args : [environment, my?.[0] ?? null, opp?.[0] ?? null, result, turn, from, to, ranks]);
    assert.ok(checkedBuildStats(row.stats, all.data), "breakdown must agree with the original per-deck counters");
    return row.stats;
  }
  await claim(a);
  assert.deepEqual(await read(), []);
  const build = async name => (await db.query(
    "insert into public.deck_builds(archetype_id,name) values($1,$2) returning id",
    [arch, name])).rows[0].id;
  const normal = await build("標準"), variant = await build("調整中");
  await claim(b);
  const other = await build("B専用");
  await db.query("insert into public.match_builds(match_id,archetype_id,build_id) values($1,$2,$3)", [ids.other, arch, other]);
  await claim(a);
  await db.exec("reset role");
  await db.query("update public.matches set played_at=$1 where id=$2", ["2026-12-23T00:00:00Z", ids.match]);
  await db.query(`
    with saved as (
      insert into public.matches(user_id,environment_id,my_deck_id,opponent_deck_id,my_archetype_id,
        opponent_archetype_id,result,turn_order,rank_tier,master_group,played_at)
      select $1, $2, $3, $4, $5, $6,
        (case when i % 2 = 0 then 'win' else 'lose' end)::public.match_result,
        (case when i % 3 = 0 then 'first' else 'second' end)::public.turn_order,
        'master', 'ruby', case when i=1 then $7::timestamptz else $8::timestamptz end
      from generate_series(1,1002) i returning id, user_id, my_archetype_id, turn_order
    ) insert into public.match_builds(match_id,user_id,archetype_id,build_id)
        select id,user_id,my_archetype_id,case when turn_order='second' then $9::uuid else $10::uuid end from saved`,
    [a, env, deck, deck2, arch, arch2, start, end, normal, variant]);
  await db.query("update public.deck_builds set archived=true where id=$1", [variant]);
  await claim(a); // A is an admin with SELECT on other users' matches.
  assert.deepEqual((await read()).map(r => [r.name, r.archived, r.total, r.wins]),
    [["標準", false, 668, 334], ["調整中", true, 334, 167], [null, false, 1, 1]]);
  const selected = { my: [arch, arch2], opp: [arch2], ranks: ["master:ruby"], from: start, to: end };
  assert.deepEqual((await read(selected)).map(r => r.total), [668, 334]);
  assert.deepEqual((await read({ ...selected, my: [arch], turn: "first", result: "win" })).map(r => r.total), [167, 0]);
  assert.deepEqual((await read({ ...selected, ranks: ["unranked"] })).map(r => r.total), [0]);
  assert.deepEqual((await read({ ...selected, opp: [arch] })).map(r => r.total), [0]);
  assert.deepEqual((await read({ ...selected, environment: env2 })).map(r => r.total), [0]);
  assert.deepEqual((await read({ ...selected, my: [arch2] })), []);
  await assert.rejects(read({ my: [] }), { code: "22023" });
  await assert.rejects(read({ ranks: ["bogus"] }), { code: "22023" });
  await claim(b);
  assert.deepEqual((await read()).map(r => [r.name, r.total]), [["B専用", 1]]);
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub:b, is_anonymous:true })]);
  await assert.rejects(read(), { code: "42501" });
  await claim(null);
  await assert.rejects(read(), { code: "42501" });
});
