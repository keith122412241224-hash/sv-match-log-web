/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const { getEventListeners } = require("node:events");
const assert = require("node:assert/strict");
const { createClient } = require("@supabase/supabase-js");
const { personalReviewRows, reviewRatingLabel } = require("../src/lib/personal-review");
const { getPersonalReview } = require("../src/lib/personal-review-server");
const { RANK_ATOMS } = require("../src/lib/rank-selection");
const auth = require("../src/lib/data");
const server = require("../src/lib/supabase/server");

const id = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const [a, b, c, env] = [1, 2, 3, 4].map(id);
const group = (myDeckId, opponentDeckId, wins, total, turnOrder = "first", firstOrder = 1) => ({
  myDeckId, opponentDeckId, cardMyDeckId: myDeckId, cardOpponentDeckId: opponentDeckId,
  turnOrder, wins, total, firstOrder
});

test("orient the assessment, never the user's results, and total both turn orders exactly once", () => {
  const pairs = [{ a, b, rating: -1 }, { a, b: c, rating: null }];
  const rows = personalReviewRows([
    group(a, b, 7, 22), group(b, a, 3, 4), group(b, a, 1, 6, "second"),
    group(a, c, 0, 14), group(a, a, 1, 15), group(c, b, 0, 12)
  ], pairs);
  assert.deepEqual(rows[0], { myDeckId: b, opponentDeckId: a, rating: 1, wins: 4, total: 10,
    first: { wins: 3, total: 4 }, second: { wins: 1, total: 6 }, highlight: true });
  assert.deepEqual(rows.slice(1).map(row => [row.rating, row.total, row.highlight]),
    [[-1, 22, false], [null, 15, false], [null, 14, false], [null, 12, false]]);
  assert.deepEqual([-2, -1, 0, 1, 2, null].map(reviewRatingLabel),
    ["× 不利", "▲ 微不利", "△ 五分", "○ 微有利", "◎ 有利", "－"]);
});

test("highlight requires a positive judgment and a losing record over at least ten personal matches", () => {
  for (const rating of [-2, -1, 0, 1, 2, null]) {
    for (const [wins, total, losing] of [[1, 9, false], [5, 10, false], [6, 10, false], [4, 10, true], [500, 1001, true]]) {
      const [row] = personalReviewRows([group(a, b, wins, total)], [{ a, b, rating }]);
      assert.equal(row.highlight, rating > 0 && losing);
    }
  }
  assert.throws(() => personalReviewRows([], [{ a, b, rating: 2 }, { a: b, b: a, rating: -2 }]));
  assert.throws(() => personalReviewRows([], [{ a, b, rating: 3 }]));
});

const periodStart = "2026-12-24T17:00:00.000+09:00", asOf = "2026-12-30T00:49:41.803Z";
const personalAsOf = "2026-12-30T10:26:00.000Z";
const release = { environmentId: env, periodStart, asOf, as_of: asOf,
  pairs: [{ a, b, rating: 2, reason: "private test marker" }] };
const stats = { version: 1, registeredMatches: 10, perspectives: 10, totalWins: 4,
  groups: [group(a, b, 4, 10)], recent: [] };

// Use the real query builder but never open a connection.
function mock(t) {
  const fixture = { user: { id: id(5), is_anonymous: false }, admin: [], edition: [release], stats, calls: [], now: Date.parse(personalAsOf) };
  t.mock.method(Date, "now", () => fixture.now);
  const client = createClient("https://example.invalid", "test", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (url, init) => {
      const { pathname, searchParams } = new URL(url);
      fixture.calls.push({ pathname, searchParams, body: init.body && JSON.parse(init.body) });
      if (pathname.endsWith("/admin_users")) {
        return fixture.adminError ? Response.json({ message: "synthetic failure" }, { status: 403 }) : Response.json(fixture.admin);
      }
      return Response.json(pathname.includes("/rpc/") ? fixture.stats : fixture.edition);
    } }
  });
  t.mock.method(client.auth, "getUser", async () => ({ data: { user: fixture.user } }));
  t.mock.method(server, "createSupabaseServerClient", async () => client);
  return fixture;
}

test("active member and admin editions use separate access paths and the same direct, half-open personal RPC", async t => {
  const fixture = mock(t);
  for (const admin of [false, true]) {
    fixture.admin = admin ? [{ id: id(6) }] : [];
    fixture.calls.length = 0;
    const review = await getPersonalReview(env, admin ? a : undefined);
    assert.equal(review.status, "ready");
    assert.equal(review.periodStart, periodStart);
    assert.equal(review.asOf, asOf);
    assert.equal(review.personalAsOf, personalAsOf);
    assert.equal(review.rows[0].highlight, true);
    assert.doesNotMatch(JSON.stringify(review), /private test marker/);
    const [, query, rpc] = fixture.calls;
    assert.equal(query.pathname, "/rest/v1/" + (admin ? "environment_review_publications" : "environment_review_member_releases"));
    assert.equal(query.searchParams.get("active"), admin ? null : "eq.true");
    assert.equal(query.searchParams.get("environment_id"), "eq." + env);
    assert.match(query.searchParams.get("select"), /pairs:payload->evaluation->pairs/);
    assert.equal(rpc.pathname, "/rest/v1/rpc/get_analysis_aggregates_v3_exclusive");
    assert.deepEqual(rpc.body, {
      p_environment_id: env, p_my_deck_id: admin ? a : null, p_opponent_deck_id: null,
      p_include_all_users: false, p_include_reversed: false, p_use_archetype: true,
      p_rank_filters: RANK_ATOMS, p_recent_deck_ids: [], p_played_from: periodStart, p_played_to: personalAsOf,
      p_result: null, p_turn_order: null
    });
  }
});

test("refresh advances personal results independently and picks up a new assessment only when published", async t => {
  const fixture = mock(t);
  const first = await getPersonalReview(env);
  fixture.now += 60000;
  fixture.stats = { ...stats, registeredMatches: 11, perspectives: 11, totalWins: 5, groups: [group(a, b, 5, 11)] };
  const second = await getPersonalReview(env);
  assert.equal(second.asOf, first.asOf);
  assert.equal(second.rows[0].rating, first.rows[0].rating);
  assert.equal(second.rows[0].total, 11);
  assert.equal(second.personalAsOf, "2026-12-30T10:27:00.000Z");
  assert.equal(fixture.calls.at(-1).body.p_played_to, second.personalAsOf);
  const nextEdition = "2026-12-30T10:10:00.500Z";
  fixture.edition = [{ ...release, asOf: nextEdition, as_of: nextEdition, pairs: [{ a, b, rating: 0 }] }];
  const third = await getPersonalReview(env);
  assert.equal(third.asOf, nextEdition);
  assert.equal(third.rows[0].rating, 0);
  assert.equal(third.personalAsOf, second.personalAsOf);
  assert.equal(third.rows[0].total, second.rows[0].total);
});

test("failed role lookup never selects either review edition or grants admin access", async t => {
  const fixture = mock(t);
  fixture.adminError = true;
  const deadline = new AbortController();
  t.mock.method(AbortSignal, "timeout", () => deadline.signal);
  assert.equal(await auth.getIsAdmin(), false);
  assert.equal((await getPersonalReview(env)).status, "unavailable");
  assert.equal(fixture.calls.length, 2);
  assert.equal(getEventListeners(deadline.signal, "abort").length, 0);
  for (const call of fixture.calls) {
    assert.equal(call.pathname, "/rest/v1/admin_users");
    assert.equal(call.searchParams.get("user_id"), "eq." + fixture.user.id);
  }
});

test("a slow role lookup can still resolve after just the comparison times out", async t => {
  const fixture = mock(t);
  const deadline = new AbortController();
  t.mock.method(AbortSignal, "timeout", ms => {
    assert.equal(ms, 6000);
    return deadline.signal;
  });
  const { promise, resolve } = Promise.withResolvers();
  const role = t.mock.method(auth, "getAdminStatus", () => {
    deadline.abort();
    return promise;
  });
  assert.equal((await getPersonalReview(env)).status, "unavailable");
  assert.deepEqual(role.mock.calls.map(call => call.arguments), [[fixture.user.id]]);
  assert.equal(getEventListeners(deadline.signal, "abort").length, 0);
  resolve(true);
  assert.equal(await promise, true);
  assert.equal(fixture.calls.length, 0);
});

test("no guest queries, no cross-environment joins, and no missing, invalid or reversed data reported as losses", async t => {
  const fixture = mock(t);
  fixture.user.is_anonymous = true;
  assert.equal((await getPersonalReview(env)).status, "unavailable");
  fixture.user.is_anonymous = false;
  assert.equal((await getPersonalReview("", a)).status, "unavailable");
  assert.equal((await getPersonalReview(env, "invalid")).status, "unavailable");
  assert.equal(fixture.calls.length, 0);
  fixture.edition = [];
  assert.equal((await getPersonalReview(env)).status, "unpublished");
  const future = new Date(fixture.now + 1).toISOString();
  for (const patch of [{ environmentId: id(99) }, { asOf: periodStart }, { as_of: periodStart }, { pairs: null },
    { asOf: future, as_of: future }]) {
    fixture.edition = [{ ...release, ...patch }];
    assert.equal((await getPersonalReview(env)).status, "unavailable");
  }
  assert.equal(fixture.calls.some(call => call.body), false);
  fixture.edition = [release];
  assert.equal((await getPersonalReview(env, b)).status, "unavailable");
  fixture.stats = { ...stats, registeredMatches: 5 };
  assert.equal((await getPersonalReview(env)).status, "unavailable");
  fixture.stats = { ...stats, groups: [] };
  assert.equal((await getPersonalReview(env)).status, "unavailable");
  fixture.stats = { ...stats, groups: [], registeredMatches: 0, totalWins: 0, perspectives: 0 };
  assert.deepEqual(await getPersonalReview(env), { status: "ready", periodStart, asOf, personalAsOf, rows: [] });
});

test("comparison endpoint only accepts member requests for a single environment and optional deck", async t => {
  const { GET } = require("../src/app/api/analysis/personal-review/route");
  const fixture = mock(t);
  async function request(query, expected) {
    const response = await GET(new Request("https://example.invalid/api/analysis/personal-review?" + query));
    assert.equal(response.status, expected);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    assert.equal(response.headers.get("Vary"), "Cookie");
    return response.json();
  }
  const query = "environment=" + env;
  const member = fixture.user;
  for (const user of [null, { is_anonymous: true }]) {
    fixture.user = user;
    await request(query, 401);
  }
  fixture.user = member;
  for (const value of ["", "environment=bad", query + "&" + query, query + "&scope=all", query + "&myDeck=", query + "&user_id=" + a,
    query + "&personalAsOf=" + personalAsOf, query + "&playedTo=" + asOf]) {
    await request(value, 400);
  }
  assert.equal(fixture.calls.length, 0);
  const body = await request(query + "&myDeck=" + a, 200);
  assert.deepEqual(Object.keys(body).sort(), ["asOf", "periodStart", "personalAsOf", "rows", "status"]);
  assert.equal(body.personalAsOf, personalAsOf);
  assert.equal(body.asOf, asOf);
  assert.doesNotMatch(JSON.stringify(body), /private test marker/);
  fixture.edition = [];
  assert.deepEqual(await request(query, 200), { status: "unpublished" });
  fixture.edition = [{ ...release, environmentId: id(999) }];
  assert.deepEqual(await request(query, 503), { status: "unavailable" });
});
