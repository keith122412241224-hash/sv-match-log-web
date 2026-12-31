/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setup, ids } = require("./match-mutations-db.cjs");

test("admin usage summary with real RLS and all migrations", async t => {
  const { db, claim } = await setup();
  t.after(() => db.close());
  const read = async days => (await db.query(days === undefined
    ? "select public.get_admin_usage_summary() as data"
    : "select public.get_admin_usage_summary($1) as data", days === undefined ? [] : [days])).rows[0].data;
  const denied = () => assert.rejects(() => read(28), { code: "42501" });
  await db.exec("set time zone 'America/Los_Angeles'; delete from public.matches");

  await t.test("invoker only, no access for visitors, members or anonymous sessions", async () => {
    const { rows } = await db.query(`select not p.prosecdef as invoker,
      has_function_privilege('anon', p.oid, 'execute') as anon,
      has_function_privilege('authenticated', p.oid, 'execute') as member
      from pg_proc p where p.oid = 'public.get_admin_usage_summary(integer)'::regprocedure`);
    assert.deepEqual(rows, [{ invoker: true, anon: false, member: true }]);
    await claim(null);
    await denied();
    await claim(ids.b);
    await denied();
    await claim(ids.a);
    await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: ids.a })]);
    await denied();
    await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: ids.a, is_anonymous: true })]);
    await denied();
  });

  await t.test("defaults to 28 completed days and rejects unsupported windows", async () => {
    await claim(ids.a);
    for (const value of [null, -7, 0, 1, 30, 91]) await assert.rejects(() => read(value), { code: "22023" });
    const summary = await read();
    assert.equal(summary.days, 28);
    const empty = { users: 0, matches: 0, first: 0, continuing: 0, returning: 0, multiDay: 0, fourDays: 0 };
    assert.deepEqual(summary.current, empty);
    assert.deepEqual(summary.previous, empty);
    assert.deepEqual(summary.today, { users: 0, matches: 0 });
    assert.equal(summary.daily.length, 28);
    assert.ok(summary.daily.every(day => day.matches === 0 && day.users === 0 && day.first === 0));
  });

  await db.exec("reset role");
  const users = Array.from({ length: 6 }, (_, i) => "10000000-0000-4000-8000-00000000000" + i);
  await db.query("insert into auth.users(id) select unnest($1::uuid[])", [users]);
  for (const days of [7, 28, 90]) await t.test(days + " days: counts, cohorts, JST boundaries and no identifying data", async () => {
    await db.exec("reset role; delete from public.matches");
    // A continues across three periods. B is new. C returns after a long absence.
    // D returned and E started in the previous period. F only appears today.
    // played_at is deliberately unrelated to when each row was registered.
    await db.query(`
      with dates as (
        select date_trunc('day', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo' as today,
          $1::int * interval '24 hours' as span
      ), events as (
        select * from dates d cross join lateral (values
          (1, today - 2*span - interval '1 microsecond', 1),
          (1, today - 2*span, 1), (1, today - span - interval '1 microsecond', 1),
          (1, today - span, 1001), (1, today - interval '144 hours', 1),
          (1, today - interval '96 hours', 1), (1, today - interval '1 microsecond', 1),
          (2, today - span, 1), (2, today - interval '1 microsecond', 1),
          (3, today - 10*span, 1), (3, today - interval '72 hours', 1),
          (4, today - 10*span, 1), (4, today - 2*span, 1), (4, today - span - interval '1 microsecond', 1),
          (5, today - 2*span, 1),
          (1, today, 1), (6, today, 2), (4, now() + interval '10 minutes', 1)
        ) v(person, registered, copies)
      )
      insert into public.matches(user_id, environment_id, my_deck_id, opponent_deck_id,
        turn_order, result, played_at, created_at, memo)
      select ($2::uuid[])[person], case when n%2=0 then $3::uuid else $4::uuid end,
        $5, $5, 'first', 'win', today - 20*span, registered, 'private note'
      from events cross join lateral generate_series(1, copies) n`, [days, users, ids.env, ids.env2, ids.deck]);
    await claim(ids.a);
    const result = await read(days);
    const asOf = Date.parse(result.asOf);
    assert.ok(Number.isFinite(asOf));
    const today = Math.floor((asOf + 9*3600000) / 86400000);
    const daily = Array.from({ length: days }, (_, i) => {
      const date = new Date((today - days + i) * 86400000).toISOString().slice(0, 10);
      const ago = days - i;
      if (ago === days) return { date, users: 2, matches: 1002, first: 1 };
      if (ago === 1) return { date, users: 2, matches: 2, first: 0 };
      const count = Number([6, 4, 3].includes(ago));
      return { date, users: count, matches: count, first: 0 };
    });
    assert.deepEqual(result, {
      days, asOf: result.asOf, today: { users: 2, matches: 3 },
      current: { users: 3, matches: 1007, first: 1, continuing: 1, returning: 1, multiDay: 2, fourDays: 1 },
      previous: { users: 3, matches: 5, first: 1, continuing: 1, returning: 1, multiDay: 2, fourDays: 0 },
      daily
    });
  });

  await t.test("first use follows the earliest remaining registration after deletions", async () => {
    await db.exec("reset role");
    // C's only prior registration is older than both 90-day windows.
    await db.query("delete from public.matches where user_id=$1 and created_at < now() - interval '180 days'", [users[2]]);
    await claim(ids.a);
    const { current, daily } = await read(90);
    assert.deepEqual(current, { users: 3, matches: 1007, first: 2, continuing: 1, returning: 0, multiDay: 2, fourDays: 1 });
    assert.equal(daily.at(-3).first, 1);
  });

  await t.test("revocation takes effect on the next call", async () => {
    await db.exec("reset role; delete from public.admin_users; set role authenticated");
    await denied();
  });
});
