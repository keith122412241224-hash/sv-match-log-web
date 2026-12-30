/* eslint-disable @typescript-eslint/no-require-imports */
// Companion to browser-smoke.cjs. Uses the same four decks as the comparison.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { decks, env } = require('./current-browser-fixture.cjs');

async function verifyPng(page, label) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'PNG保存（X用）', exact: true }).click()
  ]);
  assert.match(download.suggestedFilename(), new RegExp('^SVML-' + label + '-[0-9]+[.]png$'));
  const file = await fs.readFile(await download.path());
  assert.equal(file.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual([file.readUInt32BE(16), file.readUInt32BE(20)], [1920, 1080]);
  assert.ok(file.length > 20000, 'expected rendered artwork');
  await download.delete();
}

async function verifyIcons(area, expected) {
  await area.waitFor();
  const images = await area.locator('[data-review-icon] img').evaluateAll(async elements => {
    await Promise.all(elements.map(img => img.decode()));
    return elements.map(img => [img.alt, img.getAttribute('src')]);
  });
  assert.deepEqual(images.map(([name]) => name).sort(), expected.map(d => d.name).sort());
  for (const [,src] of images) assert.match(src, /^\/deck-icons\/\d+\.webp$/);
}

async function verifyGraph(graph) {
  await verifyIcons(graph, decks.slice(0, 3));
  assert.equal(await graph.locator('[data-edge-id]').count(), 2);
  assert.deepEqual((await graph.locator('[data-review-stats]').allTextContents()).sort(), ['60% / 10戦', '65% / 20戦']);
}

async function checkCreator(page, origin, state) {
  await page.goto(origin + '/admin/creator/images');
  const tier = page.locator('[data-tier-artwork]');
  await verifyIcons(tier, decks);
  assert.equal(new URL(page.url()).pathname, '/admin/creator');
  assert.equal(await page.locator('input[type=file]').count(), 0);
  assert.equal(await page.getByRole('button', { name: /手動作成|画像ライブラリ|画像を追加/ }).count(), 0);
  await verifyIcons(tier.locator('[data-live-tier="1"]'), decks.slice(0, 1));
  await page.getByLabel('表示範囲').selectOption('tier2');
  await verifyIcons(tier, decks.slice(0, 2));
  await page.getByLabel('表示倍率').selectOption('double');
  await verifyPng(page, 'Tier表');
  await page.getByRole('button', { name: '相関図', exact: true }).click();
  const graph = page.locator('[data-correlation-artwork]');
  await verifyGraph(graph);
  assert.match(await page.locator('section[aria-label="総合環境評価の出力"] [aria-live=polite]').first().textContent(), /矢印がない1デッキは非表示/);
  const stats = page.getByRole('checkbox', { name: '勝率・対戦数' });
  await stats.uncheck();
  assert.equal(await graph.locator('[data-review-stats]').count(), 0);
  await stats.check();
  await verifyGraph(graph);
  await verifyPng(page, '相関図');
  await page.getByRole('checkbox', { name: '「かなり有利」のみ' }).check();
  await verifyIcons(graph, decks.slice(0, 2));
  assert.equal(await graph.locator('[data-review-stats]').textContent(), '65% / 20戦');
  await page.getByRole('link', { name: 'OBS表示管理', exact: true }).click();
  for (const [label, path] of [['Tier表','live/tier'], ['相関図','live/correlation'], ['環境データ','environment']]) {
    const input = page.getByLabel(label + 'のOBS URL', { exact: true });
    const href = origin + '/admin/obs/' + path;
    await page.waitForFunction(({label,href}) => document.querySelector('[aria-label="' + label + 'のOBS URL"]')?.value === href, { label, href });
    assert.ok(await input.isVisible());
  }
  await page.goto(origin + '/admin/obs/live/tier?scope=tier2');
  await verifyIcons(tier, decks.slice(0, 2));
  await page.goto(origin + '/admin/obs/live/correlation?transparent=1');
  await verifyGraph(graph);
  assert.equal(await page.locator('main').evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  assert.equal(await page.getByRole('button', { name: /PNG/ }).count(), 0);
  // Reopen the same registered source during a handover. Its old edition
  // remains in storage, but no publication may be read or rendered.
  const gap = /受付中の環境がありません/;
  const start = state.calls.length;
  env.allow_match_input = false;
  try {
    await page.reload();
    await page.getByText(gap).waitFor();
    assert.equal(await graph.count(), 0);
    await page.goto(origin + '/admin/obs/live/tier?scope=tier2');
    await page.getByText(gap).waitFor();
    assert.equal(await tier.count(), 0);
    await page.goto(origin + '/admin/creator');
    await page.getByText(gap).waitFor();
    assert.ok(await page.getByRole('button', { name: /PNG保存/ }).isDisabled());
    assert.ok(!state.calls.slice(start).includes('environment_review_publications'));
  } finally {
    env.allow_match_input = true;
  }
  await page.reload();
  await verifyIcons(tier, decks);
  console.log('PASS: saved OBS sources, PNG and studio stop during closed windows and recover on reload');
  state.published = false;
  await page.goto(origin + '/admin/creator');
  await page.getByText(/現在の環境に確定版がありません/).waitFor();
  assert.ok(await page.getByRole('button', { name: /PNG保存/ }).isDisabled());
  assert.equal(await tier.count() + await graph.count(), 0);
  console.log('PASS: current icons, Tier and graph PNGs, orphan removal, values, filters, OBS, unpublished');
}
module.exports = { checkCreator };
