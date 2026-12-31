/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { todayRecord, guestTodayRecord, dayMs } = require("../src/lib/match-today");
const { homeDayStart, buildHomePeriods } = require("../src/lib/home-periods");
const { summarizeMatches } = require("../src/lib/analytics");
const { GET } = require("../src/app/api/matches/today/route");
const data = require("../src/lib/data");
const server = require("../src/lib/supabase/server");

const env = "00000000-0000-4000-8000-000000000003";
const dayStart = "2026-12-30T15:00:00.000Z";
const win = { result: "win" }, loss = { result: "lose" };

test("today matches the home JST day, including guest edits without reordering the original list", () => {
  const game = (played_at, result, environment_id = env) => ({ played_at, ...result, environment_id, turn_order: "first" });
  const rows = [
    game("2026-12-30T14:59:59.999999Z", win),
    game("2026-12-31T14:59:59.999999Z", win),
    game("2026-12-31T15:00:00.000Z", loss),
    game(dayStart, loss),
    game("2026-12-31T14:00:00Z", win),
    game("2026-12-31T14:30:00Z", loss, "other")
  ];
  const saved = structuredClone(rows);
  const now = new Date("2026-12-31T14:59:59.999Z");
  const today = guestTodayRecord(rows, env, now);
  assert.deepEqual(rows, saved);
  assert.deepEqual(today, { dayStart, wins: 2, total: 3, streak: 2 });
  const recent = rows.filter(row => row.environment_id === env).sort((a,b) => Date.parse(b.played_at) - Date.parse(a.played_at));
  const home = buildHomePeriods({ dashboard: { recent, summary: summarizeMatches(recent) }, dayStart }).today;
  assert.equal(home.total, today.total);
  assert.equal(home.wins, today.wins);
  rows[1].result = "lose";
  assert.deepEqual(guestTodayRecord(rows, env, now), { dayStart, wins: 1, total: 3, streak: 0 });
  assert.deepEqual(todayRecord(dayStart, []), { dayStart, wins: 0, total: 0, streak: 0 });
  assert.equal(todayRecord(dayStart, [win, loss, win, win, win]).streak, 1);
});

const request = (suffix = "") => GET(new Request("http://localhost/api/matches/today?environment_id=" + env + suffix));
test("daily API requires a member and rejects user overrides or duplicate environment parameters", async t => {
  const db = t.mock.method(server, "createSupabaseServerClient", async () => { throw new Error(); });
  let user;
  t.mock.method(data, "getCurrentUser", async () => user);
  for (user of [null, { id: "guest", is_anonymous: true }, { id: "unknown" }]) {
    assert.equal((await request()).status, 401);
  }
  user = { id: "member", is_anonymous: false };
  for (const suffix of ["invalid", "&user_id=other", "&environment_id=" + env, "&scope=all"]) {
    assert.equal((await request(suffix)).status, 400);
  }
  assert.equal(db.mock.callCount(), 0);
});

test("an admin also sees only their own totals, beyond 1,000 results, and no partial results on failure", async t => {
  const games = [...Array(1001).fill(win), loss, win];
  const offsets = [];
  const start = homeDayStart(new Date());
  const end = new Date(Date.parse(start) + dayMs).toISOString();
  let fail = false;
  t.mock.method(data, "getCurrentUser", async () => ({ id: "self", is_anonymous: false, app_metadata: { admin: true } }));
  t.mock.method(server, "createSupabaseServerClient", async () => ({
    from(table) {
      assert.equal(table, "matches");
      const filters = [], orders = [];
      let first, last;
      return {
        select(fields) { assert.equal(fields, "result"); return this; },
        eq(...args) { filters.push(args); return this; },
        gte(field, bound) { assert.deepEqual([field, bound], ["played_at", start]); return this; },
        lt(field, bound) { assert.deepEqual([field, bound], ["played_at", end]); return this; },
        order(field, opts) { orders.push([field, opts.ascending]); return this; },
        range(from, to) { first = from; last = to; offsets.push(from); return this; },
        abortSignal() {
          assert.deepEqual(filters, [["user_id", "self"], ["environment_id", env]]);
          assert.deepEqual(orders, [["played_at", false], ["id", false]]);
          if (fail && first) return { error: "private detail" };
          return { data: games.slice(first, last + 1) };
        }
      };
    }
  }));
  const response = await request();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /private, no-store/);
  assert.deepEqual(await response.json(), { dayStart: start, total: 1003, wins: 1002, streak: 1001 });
  assert.deepEqual(offsets, [0, 500, 1000]);
  fail = true;
  const error = await request();
  assert.equal(error.status, 503);
  assert.equal(await error.json(), null);
});
