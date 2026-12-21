/* eslint-disable @typescript-eslint/no-require-imports */
// In-memory PostgreSQL only. Exercise the original public RPC, then upgrade it in place.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PGlite } = require(process.env.PGLITE_MODULE ||
  path.resolve("build/migration-step2-baseline/tools/node_modules/@electric-sql/pglite"));
const { deckTrend } = require("../src/lib/environment-dashboard");
const { parseEnvironmentDashboardV4, buildEnvironmentViewV4 } = require("../src/lib/environment-dashboard-v4");
const { RANK_ATOMS } = require("../src/lib/rank-selection");
const migrations = path.join(__dirname, "../supabase/migrations");
const migration = name => fs.readFileSync(path.join(migrations, name + ".sql"), "utf8");
const ratesFiles = fs.readdirSync(migrations).filter(file => /^\d{14}_public_meta_movement_rates\.sql$/.test(file));
assert.equal(ratesFiles.length, 1);
const ratesSql = fs.readFileSync(path.join(migrations, ratesFiles[0]), "utf8");
const rollbackRates = fs.readFileSync(path.join(__dirname, "../docs/rollback-public-meta-movement-rates.sql"), "utf8");

test("public meta trends use only eligible aggregate windows", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-21T06:37:00Z") });
  await db.exec(`
    set time zone 'UTC';
    create role anon;
    create role authenticated;
    create role service_role;
    create schema private;
    create schema auth;
    create function auth.jwt() returns jsonb language sql
      as $$ select nullif(current_setting('request.jwt.claims', true),'')::jsonb $$;
    create function auth.uid() returns uuid language sql as $$ select (auth.jwt()->>'sub')::uuid $$;
    create table public.environments (
      id uuid primary key default gen_random_uuid(), name text, created_at timestamptz, start_date date,
      allow_match_input boolean default true, match_input_start_at timestamptz, match_input_end_at timestamptz,
      dashboard_end_at timestamptz
    );
    create table public.deck_archetypes (id uuid primary key, name text unique, class_name text);
    create table public.matches (
      environment_id uuid, user_id uuid, played_at timestamptz, my_archetype_id uuid,
      opponent_archetype_id uuid, result text, rank_tier text, master_group text, grandmaster_rating text
    );
    create function public.is_match_input_window_open(boolean,timestamptz,timestamptz,timestamptz)
    returns boolean language sql as 'select $1 and ($2 is null or $2 <= $4) and ($3 is null or $3 > $4)';
    create view cutoff as select date_bin(interval '30 minutes', statement_timestamp(), timestamptz 'epoch') as at;
    insert into public.environments(name,created_at) select 'Current', at - interval '336 hours' from cutoff;
    insert into public.environments(name,created_at) select 'Other', at - interval '600 hours' from cutoff;
    insert into public.deck_archetypes select lpad(n::text,32,'0')::uuid, chr(64+n) from generate_series(1,10) n;
  `);
  await db.exec(migration("20261201070537_effective_environment_periods"));
  await db.exec(migration("20261205051143_public_meta_rankings"));

  const read = async () => (await db.query("select public.get_current_public_meta() as snapshot")).rows[0].snapshot;
  const reset = async () => db.exec("truncate public.matches, private.public_meta_cache");
  // Values are opponent counts. The '-' group is unclassified and remains in the denominator.
  async function add(age, groups, users = {}, environment = "Current") {
    const rows = Object.entries(groups).map(([name, count]) => ({ name, count, users: users[name] ?? 3 }));
    await db.query(`
      insert into public.matches
      select e.id, lpad((100 + i % g.users)::text,32,'0')::uuid, cutoff.at - $1::interval,
        (select id from public.deck_archetypes where name = 'A'), d.id, case when i%2=0 then 'win' else 'lose' end,
        case i%3 when 0 then 'master' when 1 then 'grandmaster' end,
        case when i%3=0 then 'diamond' end, case when i%3=1 then 'epic' end
      from jsonb_to_recordset($2) g(name text, count int, users int)
      cross join lateral generate_series(1,g.count) i
      cross join cutoff cross join public.environments e
      left join public.deck_archetypes d on d.name = g.name
      where e.name = $3
    `, [age, JSON.stringify(rows), environment]);
  }

  const previous = { A:20, B:20, C:20, D:20, E:20, F:20, G:20, H:20, J:20, "-":20 };
  const current = { A:30, B:28, C:28, D:27, E:10, F:12, G:12, H:13, I:20, "-":20 };
  await add("336 hours", previous);
  await add("168 hours", current);
  await add("336 hours 1 microsecond", { J:500 });
  await add("0 hours", { J:500 });
  await add("20 hours", { J:500 }, {}, "Other");
  await add("250 hours", { I:500 }, {}, "Other");
  const old = await read();
  assert.equal(old.totalMatches, 200);
  await db.exec(migration("20261221073320_public_meta_trends"));

  await t.test("upgrade preserves both TOP5s, excludes cutoff rows and limits each direction to three", async () => {
    const { trends, ...snapshot } = await read();
    assert.deepEqual(snapshot, old);
    assert.equal(trends.history.length, old.encounters.length);
    for (const [i, values] of trends.history.entries()) {
      assert.deepEqual(values, Array(7).fill(Number(old.encounters[i].rate.toFixed(1))));
    }
    const ref = (name, count) => ({ name, delta: count / 2 });
    assert.deepEqual(trends.comparison, {
      previousStart: "2026-12-07T06:30:00+00:00",
      increases: [ref("A",10), ref("B",8), ref("C",8)],
      decreases: [ref("E",-10), ref("F",-8), ref("G",-8)]
    });
    assert.deepEqual(Object.keys(trends).sort(), ["comparison", "history"]);
  });

  const rates = (name, previousRate, currentRate) => ({ name, previousRate, currentRate });
  await t.test("upgrade, rollback and reapply replace warm cache entries without changing ranks or history", async () => {
    const legacy = await read();
    await db.exec(ratesSql);
    const updated = await read();
    assert.deepEqual(updated, { ...legacy, trends: { ...legacy.trends, comparison: {
      previousStart: legacy.trends.comparison.previousStart,
      increases: [rates("A",10,15), rates("B",10,14), rates("C",10,14)],
      decreases: [rates("E",10,5), rates("F",10,6), rates("G",10,6)]
    } } });
    assert.ok(updated.trends.comparison.decreases.every(row =>
      !updated.encounters.some(deck => deck.name === row.name)));
    await db.exec(rollbackRates);
    assert.deepEqual(await read(), legacy);
    await db.exec(ratesSql);
    assert.deepEqual(await read(), updated);
  });

  await t.test("member v4 and public data agree on all ranks, both windows and both directions", async () => {
    const environment = (await db.query("select id from public.environments where name='Current'")).rows[0].id;
    const aggregate = () => db.query(
      "select private.get_environment_dashboard_aggregates_v4($1, '7d', $2) as data", [environment, RANK_ATOMS]);
    await assert.rejects(aggregate(), { code:"42501" });
    await db.exec(`set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000100","is_anonymous":false}'`);
    const result = await aggregate();
    await db.exec("reset request.jwt.claims");
    const data = parseEnvironmentDashboardV4(result.rows[0].data, { environment, period:"7d", ranks:RANK_ATOMS });
    const member = buildEnvironmentViewV4(data);
    const pub = await read();
    const { comparison } = pub.trends;
    assert.equal(data.current.total.totalMatches, pub.totalMatches);
    assert.equal(data.previous.total.totalMatches, 200);
    assert.deepEqual([data.previous.start, data.previous.end, data.current.start, data.current.end],
      [comparison.previousStart, pub.periodStart, pub.periodStart, pub.periodEnd]);
    assert.deepEqual(pub.encounters, member.encounters.map(d => ({ name:d.name, rate:d.encounterRate })));
    assert.deepEqual(pub.wins, member.wins.map(d => ({ name:d.name, rate:d.winRate })));
    for (const direction of ["increases", "decreases"]) {
      assert.deepEqual(comparison[direction], member[direction].map(d =>
        rates(d.name, Number(d.trend.previous.toFixed(1)), Number(d.trend.current.toFixed(1)))));
    }
  });

  await t.test("the public projection is identical under both roles and grants no direct row access", async () => {
    const expected = await read();
    for (const role of ["anon", "authenticated"]) {
      await db.exec("truncate private.public_meta_cache");
      await db.exec("set role " + role);
      try {
        assert.deepEqual(await read(), expected);
        await assert.rejects(db.query("select * from public.matches"), { code:"42501" });
        await assert.rejects(db.query("select * from private.public_meta_cache"), { code:"42501" });
        assert.doesNotMatch(JSON.stringify(expected), /delta|user_id|contributors|deckId|[a-f0-9]{8}-[a-f0-9]{4}-/);
      } finally {
        await db.exec("reset role");
      }
    }
  });

  await t.test("five-minute refresh, including changed late registrations", async () => {
    const initial = await read();
    await add("1 hour", { A:50 });
    assert.deepEqual(await read(), initial);
    t.mock.timers.tick(300000);
    const fresh = await read();
    assert.equal(fresh.totalMatches, 250);
    assert.equal(fresh.trends.history[0][6], 32);
    assert.deepEqual(fresh.trends.comparison.increases[0], rates("A",10,32));
  });

  await t.test("each percentage uses its own denominator and ranking precedes display rounding", async () => {
    await reset();
    await add("200 hours", { A:7, B:4, C:21, "-":13 }); // 45 matches
    await add("100 hours", { A:7, B:5, C:11, "-":7 }); // 30 matches
    const { comparison } = (await read()).trends;
    // Both gains equal 7/90 before rounding, so A wins the tie by ID.
    // Reconstructing the previous rate from 23.3 minus 7.8 would produce 15.5.
    assert.deepEqual(comparison.increases, [rates("A",15.6,23.3), rates("B",8.9,16.7)]);
    assert.deepEqual(comparison.decreases, [rates("C",46.7,36.7)]);
  });

  await t.test("history keeps gaps for suppressed prefixes and ranks outside TOP5", async () => {
    await reset();
    await add("265 hours", { B:25 }, { B:2 }); // Highest rank cannot be published at offsets -6 and -5.
    await add("168 hours", { A:20, "-":20 });
    await add("95 hours", { C:21, D:21, E:21, F:21, G:21 }); // A drops to sixth.
    await add("20 hours", { A:15, "-":15 });
    const snap = await read();
    assert.equal(snap.encounters[0].name, "A");
    assert.deepEqual(snap.trends.history[0], [null, null, 50, null, null, null, 20]);
    assert.equal(snap.trends.comparison, null); // Only 25 matches in the previous week.
  });

  await t.test("withhold the rest of a change ranking after either window fails the contributor floor", async () => {
    await reset();
    await add("300 hours", previous, { E:2 });
    await add("100 hours", current, { B:2 });
    const snap = await read();
    assert.deepEqual(snap.encounters.map(d => d.name), ["A"]);
    assert.deepEqual(snap.trends.comparison.increases, [rates("A",10,15)]);
    assert.deepEqual(snap.trends.comparison.decreases, []);
    await reset();
    await add("1 hour", { A:40 }, { A:2 });
    assert.deepEqual(await read(), { environmentName:"Current" });
  });

  await t.test("match member thresholds before rounding (30 games and 0.5 percentage points)", async () => {
    const period = count => ({ encounter: { status:"available", count } });
    for (const n of [29, 30, 200, 201]) {
      await reset();
      await add("200 hours", { A:3, B:4, "-":n-7 });
      await add("100 hours", { A:4, B:3, "-":n-7 });
      const total = { status:"available", totalMatches:n };
      const member = deckTrend({ key:"A", current:period(4), previous:period(3) }, total, total);
      const { comparison } = (await read()).trends;
      if (member.state === "insufficient") assert.equal(comparison, null);
      else {
        const prior = Number(member.previous.toFixed(1)), now = Number(member.current.toFixed(1));
        assert.deepEqual(comparison.increases, member.state === "increase" ? [rates("A",prior,now)] : []);
        assert.deepEqual(comparison.decreases, member.state === "increase" ? [rates("B",now,prior)] : []);
      }
    }
  });

  await t.test("an opening edit invalidates historical results even when the latest seven days match", async () => {
    const prior = await read();
    assert.ok(prior.trends.comparison);
    await db.exec("update public.environments set created_at = created_at + interval '1 microsecond'");
    const partial = await read();
    assert.equal(partial.periodStart, prior.periodStart);
    assert.equal(partial.trends.comparison, null);
  });

  await t.test("scheduled rollover cannot mix cached periods or use observations before the opening", async () => {
    await db.exec(`insert into public.environments(name,created_at,match_input_start_at)
      select 'Next', at - interval '3 hours', at - interval '1 hour' from cutoff`);
    await add("1 hour 1 microsecond", { C:100 }, {}, "Next");
    await add("1 hour", { D:30 }, {}, "Next");
    const next = await read();
    assert.equal(next.environmentName, "Next");
    assert.equal(next.totalMatches, 30);
    assert.deepEqual(next.trends.history, [[null, null, null, null, null, null, 100]]);
    assert.equal(next.trends.comparison, null);
    await db.exec("update public.environments set dashboard_end_at = statement_timestamp() - interval '15 minutes' where name = 'Next'");
    const ended = await read();
    assert.equal(ended.totalMatches, 30);
    assert.equal(ended.trends, undefined);
  });

  await t.test("rollback removes cached extensions and restores the original RPC under anon", async () => {
    await db.exec("update public.environments set allow_match_input = false where name = 'Next'");
    await db.exec(rollbackRates);
    const { trends, ...currentOnly } = await read();
    assert.ok(trends.history.length);
    await db.exec(fs.readFileSync(path.join(__dirname, "../docs/rollback-public-meta-trends.sql"), "utf8"));
    await db.exec("set role anon");
    assert.deepEqual(await read(), currentOnly);
    await db.exec("reset role");
    await db.exec(migration("20261221073320_public_meta_trends"));
    assert.deepEqual(await read(), { ...currentOnly, trends });
  });
});
