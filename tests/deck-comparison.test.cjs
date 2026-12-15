/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { renderToStaticMarkup } = require('react-dom/server');
const { default: page, metadata } = require('../src/app/reports/2026-12-15-deck-comparison/page');
const { ReportList } = require('../src/components/environment/ReportList');
const { deckComparison } = require('../src/lib/deck-comparison');

test('special feature uses only public material, five linked images and one video', async () => {
  const html = renderToStaticMarkup(await page({ searchParams: Promise.resolve({}) }));
  assert.equal(metadata.openGraph.images[0].url, deckComparison.cover);
  assert.equal(metadata.twitter.card, 'summary_large_image');
  assert.equal(html.match(/<iframe/g)?.length, 1);
  assert.match(html, /2,214戦/);
  assert.doesNotMatch(html, /691戦|67\.2％|\dpt|評価確定時のTier表|環境レポートタブに戻る/);
  for (const key of ['cover', 'rates', 'encounters', 'matchups', 'deck']) {
    const src = '/report-media/2026-12-15/' + key + '.webp';
    assert.ok(fs.existsSync(path.join(__dirname, '../public', src)));
    assert.ok(html.includes('href="' + src + '"') && html.includes('src="' + src + '"'));
  }
  let last = -1;
  for (const token of ['cover.webp', '66.9％', 'rates.webp', '56.5％', 'encounters.webp',
    '68.8％', 'matchups.webp', '810エーテル', 'deck.webp', '38,940', '72,610',
    'https://www.youtube-nocookie.com/embed/-3LUwCS04VQ', 'href="https://youtu.be/-3LUwCS04VQ"']) {
    const at = html.indexOf(token, last + 1);
    assert.ok(at > last, token);
    last = at;
  }
});

test('feature appears once between newer and older reports and preserves member navigation', async () => {
  const reports = ['2026-12-19', '2026-12-12'].map(day => ({
    title: day, slug: day, publishedAt: day + 'T09:00:00Z', summary: '概要', environment: '合成環境',
  }));
  const articleQuery = '?tab=reports&period=7d';
  const html = renderToStaticMarkup(ReportList({ reports, articleQuery }));
  const links = [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1].replaceAll('&amp;', '&'));
  assert.deepEqual(links, ['/reports/2026-12-19', deckComparison.path, '/reports/2026-12-12'].map(href => href + articleQuery));
  assert.equal(reports.length, 2);
  const back = renderToStaticMarkup(await page({ searchParams: Promise.resolve({tab:'reports', period:'7d', other:'ignore'}) }));
  assert.ok(back.includes('href="/environment?tab=reports&amp;period=7d"'));
  assert.ok(!back.includes('other=ignore'));
});
