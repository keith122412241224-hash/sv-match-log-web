/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToReadableStream, renderToStaticMarkup } = require("react-dom/server");
const { LatestReport } = require("../src/components/environment/LatestReport");
const { PublicEnvironmentNav } = require("../src/components/environment/PublicEnvironmentNav");
const { AppHeader } = require("../src/components/AppHeader");
const archive = require("../src/lib/public-reports");
const { deckComparison } = require("../src/lib/deck-comparison");

async function renderReport(placement) {
  const stream = await renderToReadableStream(React.createElement(LatestReport, { placement }));
  await stream.allReady;
  return new Response(stream).text();
}
const links = html => [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map(match => match[1]);

test("every public page links to all five free destinations, including card search", () => {
  for (const landing of [true, false]) {
    const html = renderToStaticMarkup(React.createElement(PublicEnvironmentNav, { landing }));
    assert.deepEqual(links(html), [
      (landing ? "" : "/?view=tier") + "#public-tier-heading", "/meta", "/matchups", "/reports", "/cards"
    ]);
  }
});

test("report and admin links follow access flags; the personal matrix is reached through analysis", () => {
  for (const [showEnvironment, showAdmin] of [[false, false], [true, false], [true, true]]) {
    const html = renderToStaticMarkup(React.createElement(AppHeader, { showEnvironment, showAdmin }));
    const nav = html.match(/<nav\b[^>]*aria-label="グローバルナビゲーション"[^>]*>(.*?)<\/nav>/s)?.[1];
    assert.ok(nav);
    assert.deepEqual(links(nav), [
      "/", "/matches", "/decks", "/analysis",
      ...(showEnvironment ? ["/environment", "/environment/reports"] : []), ...(showAdmin ? ["/admin"] : [])
    ]);
  }
});

test("only the newest published summary is featured, with a cover and role-appropriate return link", async t => {
  const list = t.mock.method(archive, "listReports", async () => [
    deckComparison, { ...deckComparison, slug: "older", title: "過去の記事" }
  ]);
  for (const placement of ["landing", "guest", "member"]) {
    const html = await renderReport(placement);
    const member = placement === "member";
    assert.deepEqual(links(html), [
      member ? "/environment/reports" : "/reports", deckComparison.path + (member ? "?tab=reports" : "")
    ]);
    assert.ok(html.includes(deckComparison.title));
    assert.ok(html.includes('src="' + deckComparison.cover + '"'));
    assert.equal(html.includes(deckComparison.summary), placement === "landing");
    assert.doesNotMatch(html, /過去の記事/);
  }
  assert.equal(list.mock.callCount(), 3);
});

test("new status is limited to 72 hours from first publication, including articles without a cover", async t => {
  const now = Date.parse("2026-12-16T00:00:00Z");
  t.mock.method(Date, "now", () => now);
  let age;
  t.mock.method(archive, "listReports", async () => [{
    slug: "example", title: "画像なし", publishedAt: new Date(now - age).toISOString(),
    updatedAt: new Date(now).toISOString(), summary: "記事の概要"
  }]);
  const cutoff = 72 * 3600000;
  for (age of [-1, 0, cutoff - 1, cutoff]) {
    const html = await renderReport("landing");
    assert.match(html, /画像なし/);
    assert.doesNotMatch(html, /<img/);
    assert.equal(html.includes(">NEW<"), age >= 0 && age < cutoff);
  }
});

test("missing and unavailable reports retain the archive link without leaking errors or stale titles", async t => {
  const list = t.mock.method(archive, "listReports", async () => []);
  assert.match(await renderReport("landing"), /公開中の環境レポートはありません/);
  list.mock.mockImplementation(async () => { throw Error("internal failure"); });
  const html = await renderReport("member");
  assert.match(html, /取得できませんでした/);
  assert.doesNotMatch(html, /internal failure/);
  assert.deepEqual(links(html), ["/environment/reports"]);
});

test("the global navigation highlights only the current destination", () => {
  for (const activeHref of ["/environment", "/environment/reports", "/admin"]) {
    const html = renderToStaticMarkup(React.createElement(AppHeader, { showAdmin: true, showEnvironment: true, activeHref }));
    const active = [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>/g)];
    assert.equal(active.length, 1);
    assert.ok(active[0][0].includes('href="' + activeHref + '"'));
  }
});
