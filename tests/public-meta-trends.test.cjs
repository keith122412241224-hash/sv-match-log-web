/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { renderToReadableStream } = require("react-dom/server");
const { getPublicMeta } = require("../src/lib/public-meta");
const data = require("../src/lib/data");
const server = require("../src/lib/supabase/server");
const page = require("../src/app/meta/page").default;

const base = {
  environmentName: "合成環境", totalMatches: 120, periodStart: "2026-12-26T15:00:00Z",
  periodEnd: "2027-01-02T15:00:00Z", updatedAt: "2027-01-02T15:04:00Z",
  encounters: [{ name: "Deck A", rate: 20 }], wins: [{ name: "Deck B", rate: 65 }]
};
const history = [[10, 11, null, 12, null, 13, 20]];
const comparison = { previousStart: "2026-12-19T15:00:00Z",
  increases: [{ name: "Deck A", delta: 1.4 }], decreases: [{ name: "Deck B", delta: -0.5 }] };
function mock(t, value) {
  t.mock.method(data, "getCurrentUser", async () => null);
  const rpc = t.mock.fn(() => ({ abortSignal: async () => ({ data: value, error: null }) }));
  t.mock.method(server, "createSupabaseServerClient", async () => ({ rpc }));
  return rpc;
}
async function render() {
  const stream = await renderToReadableStream(await page());
  await stream.allReady;
  return new Response(stream).text();
}

test("public page uses one public projection, separates day-6 change from week-on-week and uses JST", async t => {
  const rpc = mock(t, { ...base, trends: { history, comparison } });
  const html = await render();
  assert.deepEqual(rpc.mock.calls.map(c => c.arguments), [["get_current_public_meta"]]);
  assert.match(html, /12\/28 10.0%、12\/29 11.0%、12\/30 掲載なし、12\/31 12.0%、01\/01 掲載なし、01\/02 13.0%、01\/03 20.0%/);
  assert.match(html, /＋10.0ポイント/);
  assert.match(html, /増加 TOP3.*＋1.4ポイント.*減少 TOP3.*−0.5ポイント/s);
  assert.match(html, /勝率 TOP5.*65.0%/s);
  const chart = html.match(/<svg [^>]*role="img"[^>]*aria-label="12\/28.*?<\/svg>/s)[0];
  const line = chart.match(/<path d="([^"]*)"/)[1];
  assert.equal((line.match(/M/g) || []).length, 3); // gaps must not be connected
  assert.equal((chart.match(/<circle/g) || []).length, 5);
});

test("old RPC and unavailable data keep the original rankings or empty state", async t => {
  const value = { ...base };
  mock(t, value);
  const html = await render();
  assert.match(html, /遭遇率 TOP5.*Deck A.*勝率 TOP5.*Deck B/s);
  assert.doesNotMatch(html, /public-encounter-trend|前の7日間と比べた/);
  for (const key of Object.keys(value)) if (key !== "environmentName") delete value[key];
  assert.match(await render(), /現在公開できる集計データはありません/);
});

test("optional history fails closed on misaligned ranks, bad rates and mismatched end points", async t => {
  const value = { ...base, trends: { history, comparison } };
  mock(t, value);
  for (const invalid of [null, [], [...history, ...history], [[20]], ...[-1, 101, "10", {}, 10.01].map(v =>
    [[v, 10, 10, 10, 10, 10, 20]]), [[10, 10, 10, 10, 10, 10, null]], [[10, 10, 10, 10, 10, 10, 19.9]]]) {
    value.trends.history = invalid;
    const { snapshot } = await getPublicMeta();
    assert.equal(snapshot.trends, undefined);
    assert.deepEqual(snapshot.encounters, base.encounters);
  }
  value.encounters = [{ name: "Deck A", rate: 12.35 }];
  value.trends.history = [[10, 10, 10, 10, 10, 10, 12.4]];
  assert.equal((await getPublicMeta()).snapshot.trends.history[0][6], Number((12.35).toFixed(1)));
});

test("malformed, partial, undersampled or opposite-sign changes cannot reach the page", async t => {
  const value = { ...base, trends: { history, comparison } };
  mock(t, value);
  const item = delta => ({ name: "A", delta });
  for (const invalid of [{ previousStart: base.periodStart }, { previousStart: "bad" },
    { decreases: [item(0.7)] }, ...[[item(0.4)], [item(1.01)], [item(-2)], [item(110)], [item(1),item(2)],
      Array(4).fill(item(2))].map(increases => ({ increases }))]) {
    value.trends.comparison = { ...comparison, ...invalid };
    assert.deepEqual((await getPublicMeta()).snapshot.trends, { history, comparison: null });
  }
  value.trends.comparison = comparison;
  value.totalMatches = 29;
  assert.equal((await getPublicMeta()).snapshot.trends.comparison, null);
  value.totalMatches = 120;
  value.periodStart = "2027-01-02T12:00:00Z";
  assert.equal((await getPublicMeta()).snapshot.trends, undefined);
  value.trends.history = [[null, null, null, null, null, null, 20]];
  const html = await render();
  assert.match(html, /比較データを集計中/);
  assert.doesNotMatch(html, /増加 TOP3|減少 TOP3|[＋−][0-9.]*ポイント/);
});

test("no IDs or unexpected fields leave the parser, including nested movement rows", async t => {
  mock(t, { ...base, trends: { history, secret: "private", comparison: { ...comparison, previousTotal: 90,
    increases: [{ ...comparison.increases[0], user_id: "private", deckId: "private" }] } } });
  assert.deepEqual((await getPublicMeta()).snapshot.trends, { history, comparison });
});
