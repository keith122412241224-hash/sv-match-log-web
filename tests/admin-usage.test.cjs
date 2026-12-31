/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { renderToStaticMarkup } = require("react-dom/server");
const { usageDays, usageDate, validUsage, getAdminUsage } = require("../src/lib/admin-usage");
const server = require("../src/lib/supabase/server");
const { filterPageview } = require("../src/components/SiteAnalytics");
const { SHADOWVERSE_CLASSES } = require("../src/lib/constants");

const otherDecks = () => SHADOWVERSE_CLASSES.map((className, i) => ({
  className, my: i === 0 ? 2 : 0, myTotal: i === 0 ? 8 : 0,
  opponent: i === 1 ? 3 : 0, opponentTotal: i === 1 ? 9 : 1
}));

const sample = () => {
  const asOf = "2026-12-31T15:00:00.000001+00:00";
  const daily = Array.from({ length: 7 }, (_, i) => ({
    date: "2026-12-" + (25 + i), users: 2, matches: 3, first: Number(i === 0)
  }));
  return {
    asOf, days: 7, today: { users: 1, matches: 2 }, daily,
    current: { users: 3, matches: 21, first: 1, continuing: 2, returning: 0, multiDay: 3, fourDays: 2 },
    previous: { users: 5, matches: 28, first: 1, continuing: 3, returning: 1, multiDay: 4, fourDays: 3 }
  };
};

test("only fixed day ranges are accepted and compare by JST civil date", () => {
  for (const input of [undefined, "1", "all", "07", "7.0", ["7", "90"], ["7"], null, " 90"]) assert.equal(usageDays(input), 28);
  for (const n of [7, 28, 90]) assert.equal(usageDays(String(n)), n);
  assert.equal(usageDate(sample().asOf, 0), "2027-01-01");
  assert.equal(usageDate("2026-12-31T14:59:59.999999Z", 0), "2026-12-31");
  assert.equal(usageDate("2024-03-01T00:00:00+09:00", -1), "2024-02-29");
});

test("refuse incomplete or inconsistent data, including additional fields in chart rows", () => {
  assert.ok(validUsage(sample(), 7));
  assert.equal(validUsage(sample(), 28), false);
  for (const change of [
    x => x.daily.pop(), x => x.daily.reverse(), x => x.daily[0].user_id = "unused",
    x => x.current.matches++, x => x.current.fourDays = 4, x => x.current.first++,
    x => x.daily[1].first++, x => x.daily[1].users = -1, x => x.previous.users = 1,
    x => x.asOf = "invalid", x => x.today = null, x => x.daily[1] = null, x => x.today.users = 1.1
  ]) {
    const row = sample();
    change(row);
    assert.equal(validUsage(row, 7), false);
  }
});

test("allow pre-migration responses but reject malformed per-class registrations", () => {
  assert.equal(validUsage(sample(), 7), true);
  const summary = () => ({ ...sample(), otherDecks: otherDecks() });
  assert.equal(validUsage(summary(), 7), true);
  for (const change of [
    x => x.otherDecks = null, x => x.otherDecks.pop(), x => x.otherDecks[0] = null,
    x => x.otherDecks[1].className = "エルフ", x => x.otherDecks[0].my = 9,
    x => x.otherDecks[1].opponent = 10, x => x.otherDecks[0].user_id = "unused",
    x => x.otherDecks[1].opponentTotal = 16, x => x.otherDecks[1].myTotal = 14,
    x => x.otherDecks[0].my = -1, x => x.otherDecks[1].opponent = 1.5
  ]) {
    const data = summary();
    change(data);
    assert.equal(validUsage(data, 7), false);
  }
});

test("the only database read is the scoped RPC, errors never become zeroes or leak to the page", async t => {
  let error = null;
  const rpc = t.mock.fn(() => ({ abortSignal: async () => ({ data: sample(), error }) }));
  t.mock.method(server, "createSupabaseServerClient", async () => ({ rpc }));
  assert.deepEqual(await getAdminUsage(7), sample());
  assert.deepEqual(rpc.mock.calls[0].arguments, ["get_admin_usage_summary", { p_days: 7 }]);
  error = { message: "private failure" };
  assert.equal(await getAdminUsage(7), null);
  rpc.mock.mockImplementation(() => { throw new Error("interrupted"); });
  assert.equal(await getAdminUsage(7), null);
});

test("dashboard excludes non-admin users before data access, displays retention and is not tracked", async t => {
  const stub = (path, exports) => {
    const id = require.resolve(path);
    require.cache[id] = { id, filename: id, loaded: true, exports };
  };
  let admin = false;
  stub("next/navigation", { redirect: target => { throw new Error("redirect " + target); } });
  stub("../src/lib/data", { getIsAdmin: async () => admin });
  stub("../src/components/AppHeader", { AdminPageLayout: ({ children }) => children });
  const page = require("../src/app/admin/usage/page");
  const rpc = t.mock.fn(() => ({ abortSignal: async () => ({ data: sample() }) }));
  t.mock.method(server, "createSupabaseServerClient", async () => ({ rpc }));
  const params = { searchParams: Promise.resolve({ days: "7" }) };
  await assert.rejects(() => page.default(params), /redirect \//);
  assert.equal(rpc.mock.callCount(), 0);
  admin = true;
  const html = renderToStaticMarkup(await page.default(params));
  assert.doesNotMatch(html, /クラス別の「その他」/);
  for (const label of ["2026/12/25 〜 2026/12/31", "2026/12/18 〜 2026/12/24", "40%", "2027/01/01 00:00", "初回", "継続", "復帰"]) {
    assert.ok(html.includes(label), label);
  }
  assert.equal(page.metadata.robots.index, false);
  rpc.mock.mockImplementation(() => ({ abortSignal: async () => ({ data: { ...sample(), otherDecks: otherDecks() } }) }));
  const updated = renderToStaticMarkup(await page.default(params)).replace(/<[^>]+>/g, "");
  for (const label of ["クラス別の「その他」", "25%2 / 8件", "33.3%3 / 9件", "—0 / 0件", "0%0 / 1件", "9.5%2 / 21件", "14.3%3 / 21件"]) {
    assert.ok(updated.includes(label), label);
  }
  global.window = { location: { origin: "https://fixture.example" } };
  global.document = { referrer: "" };
  assert.equal(filterPageview({ type: "pageview", url: window.location.origin + "/admin/usage?days=7" }), null);
});
