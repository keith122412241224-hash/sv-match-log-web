/* eslint-disable @typescript-eslint/no-require-imports */
// Local Next + read-only synthetic HTTP fixture. See docs/browser-current.md.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const { loadChromium, launchOptions } = require('./browser-runtime.cjs');
const { currentFixture, user, decks, others, env } = require('./current-browser-fixture.cjs');
const [a,b] = decks;
const origin = 'http://127.0.0.1:3217', apiOrigin = 'http://127.0.0.1:54329';
const output = path.resolve('build/browser-proof');
const button = (area, name) => area.getByRole('button', { name, exact: true });

async function checkLayout(page) {
  assert.equal(await page.getByRole('button', { name: /PNG|画像で保存/ }).count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page.url());
}

// Request documents without a browser so navigation prefetches cannot skew
// counts. Change the same user's role between requests to test revocation.
async function checkHomeReads(request, state) {
  for (const admin of [false, true, false]) {
    state.admin = admin;
    const start = state.calls.length;
    const response = await request.get(origin + '/');
    assert.equal(response.status(), 200);
    assert.match(await response.text(), /振り返り候補/);
    const calls = state.calls.slice(start);
    for (const name of ['admin_users', 'get_environment_reports', 'get_editorial_articles']) {
      assert.equal(calls.filter(call => call === name).length, 1, name);
    }
    assert.deepEqual(calls.filter(call => call.startsWith('environment_review_')),
      [admin ? 'environment_review_publications' : 'environment_review_member_releases']);
  }
  console.log('PASS: one home role lookup and one report/article list per request, including after revocation');
}

async function checkReviewTimes(page, review, state, requestedAt) {
  assert.ok(Date.parse(state.personalAsOf) >= requestedAt, 'the personal window must be fresh');
  const jst = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  for (const [label, value] of [['環境開始', state.periodStart], ['環境評価', state.asOf], ['自分の勝率', state.personalAsOf]]) {
    const row = review.locator('dl > div').filter({ has: page.getByText(label, { exact: true }) });
    const time = row.locator('time[datetime="' + value + '"]');
    await time.waitFor({ state: 'visible' });
    assert.equal(await time.innerText(), jst.format(new Date(value)));
  }
}

async function checkMember(page, state) {
  const start = state.calls.length; // exclude earlier role-switching probes
  const main = page.locator('main');
  const review = main.locator('#personal-review');
  for (const width of [390, 1365]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(origin + '/');
    const stats = page.getByRole('region', { name: '自分の戦績' });
    await main.getByText('標準型', { exact: true }).waitFor();
    await main.getByText('振り返り候補', { exact: true }).waitFor();
    assert.equal(await button(stats, '今日').getAttribute('aria-pressed'), 'true');
    for (const [name, total, wins, percent] of [['今日',25,12,'48%'], ['直近20戦',20,9,'45%'], ['環境全体',30,17,'56.7%']]) {
      await button(stats, name).click();
      await stats.getByRole('heading', { name: new RegExp(total + '戦') }).waitFor();
      const text = (await stats.innerText()).replace(/\s/g, '');
      for (const expected of [wins + '勝' + (total-wins) + '敗', percent, '7連勝中', 'よく当たる相手', b.name]) assert.ok(text.includes(expected), expected);
      assert.equal(await stats.locator('ol[aria-label] li').count(), 20);
    }
    assert.equal(await main.locator('article:visible, table:visible tbody tr').filter({ hasText: a.name }).count(), 10);
    await checkLayout(page);
    const openedAt = Date.now();
    await main.getByRole('link', { name: '対面ごとに比較する' }).click();
    await review.getByText('振り返り候補', { exact: true }).waitFor();
    await checkReviewTimes(page, review, state, openedAt);
    const url = new URL(page.url());
    assert.equal(url.hash, '#personal-review');
    assert.equal(url.searchParams.get('environment'), env.id);
    assert.equal(url.searchParams.get('myDeck'), a.id);
    const highlight = review.locator('details[open]').filter({ hasText: b.name });
    const text = (await highlight.innerText()).replace(/\s/g, '');
    for (const expected of ['◎有利', '42.1%', '8勝11敗', '先攻6勝4敗60%', '後攻2勝7敗22.2%']) assert.ok(text.includes(expected), expected);
    assert.equal(await review.locator('summary').filter({ hasText: '参考値' }).count(), 3);
    assert.equal(await review.locator('summary').count(), 4);
    const mirror = review.locator('summary').filter({ hasText: a.name });
    assert.match((await mirror.innerText()).replace(/\s/g, ''), /－100%1勝0敗/);
    const previous = state.personalAsOf;
    const refreshedAt = Date.now();
    await Promise.all([
      page.waitForResponse(response => response.url().startsWith(origin + '/api/analysis/personal-review?') && response.ok()),
      button(review, '比較を更新').click()
    ]);
    assert.ok(Date.parse(state.personalAsOf) > Date.parse(previous));
    await checkReviewTimes(page, review, state, refreshedAt);
    await checkLayout(page);
    await button(main, 'デッキ別').click();
    await main.locator('[data-matchup-cell="' + a.id + '/' + b.id + '"]').getByText('42.1%').waitFor();
    await button(main, '対面勝率表').click();
    const row = main.getByRole('row').filter({ has: page.getByRole('rowheader', { name: new RegExp(a.name) }) });
    await row.getByRole('cell', { name: /42.1%.*8勝\s*\/\s*19戦/ }).waitFor();
    await require("./matrix-deck-selector.browser.cjs").exercisePersonalSelector(page, [...decks, ...others], state.calls);
    await button(main, '環境と比較').click();
    await review.getByText('振り返り候補', { exact: true }).waitFor();
    await checkLayout(page);
    console.log('PASS: member periods, deep link, comparison and views at ' + width);
  }
  state.unavailable = true;
  await page.reload();
  await button(review, '再読み込み').waitFor();
  state.unavailable = false;
  await button(review, '再読み込み').click();
  await review.getByText('42.1%').waitFor();
  state.published = false;
  await page.reload();
  await review.getByText(/まだ公開されていません/).waitFor();
  state.published = true;
  for (const scope of ['mine', 'all']) {
    await page.goto(origin + '/matrix?environment=' + env.id + '&scope=' + scope + '&ranks=unranked,aa');
    const target = scope === 'mine' ? '#personal-matrix' : '#review-matrix';
    await main.locator(target).waitFor();
    const url = new URL(page.url());
    assert.equal(url.hash, target);
    assert.equal(url.pathname, scope === 'mine' ? '/analysis' : '/environment');
    assert.equal(url.searchParams.get('environment'), env.id);
    assert.equal(url.searchParams.get('ranks'), 'unranked,aa');
    if (scope === 'mine') await main.getByRole('heading', { name: '自分の対面勝率表' }).waitFor();
    else {
      const matrix = main.locator(target);
      assert.equal(await button(main,'実測勝率').count(), 0);
      await matrix.getByRole('button', { name: new RegExp(a.name + ' 対 ' + b.name) }).click();
      const detail = await matrix.locator('article').innerText();
      assert.match(detail,/65\.0%/);
      assert.match(detail,/20戦/);
    }
    await checkLayout(page);
  }
  const memberCalls = state.calls.slice(start);
  assert.ok(memberCalls.includes('environment_review_member_releases'));
  assert.ok(!memberCalls.includes('environment_review_publications'));
  console.log('PASS: retry, unpublished, both matrix redirects, rank preservation and measured cell');
}

async function checkRenamedGuides(page) {
  const puppet = '/deck-guides/puppet-nemesis', af = '/deck-guides/artifact-nemesis';
  for (const width of [390, 1365]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(origin + puppet);
    for (const [path, name, icon, tier] of [[puppet, 'N人形ネメシス', 11174110, 2], [af, '人形AFネメシス', 10774120, 1]]) {
      const title = page.getByRole('heading', { level: 1, name: new RegExp(name) });
      await title.waitFor();
      assert.equal(new URL(page.url()).pathname, path);
      assert.ok((await page.title()).includes(name));
      const portrait = await title.locator('img').evaluate(async img => {
        await img.decode();
        return img.currentSrc;
      });
      assert.equal(portrait, origin + '/deck-icons/' + icon + '.webp');
      const stats = page.locator('#matchups');
      await stats.getByText('Tier ' + tier, { exact: true }).waitFor();
      await checkLayout(page);
      if (path === puppet) {
        assert.match(await page.locator('#recipe').innerText(), /アリス入りのニュートラル型/);
        await stats.getByRole('link', { name: /人形AFネメシス/ }).click();
      } else {
        assert.match(await stats.innerText(), /遭遇率\s*20/);
        assert.equal(await stats.getByRole('link', { name: /N人形ネメシス/ }).getAttribute('href'), puppet);
      }
    }
  }
  console.log('PASS: both Nemesis guides, legacy publications, portraits, Tier, links and current names');
}

async function checkMatchInput(page, guest) {
  const summary = page.getByRole('region', { name: '本日の戦績' });
  const opponent = page.getByRole('button', { name: /^相手デッキ / });
  const dialog = page.getByRole('dialog');
  const ranking = dialog.getByRole('region', { name: /遭遇率\s*TOP5/ });
  const requests = [];
  const record = request => requests.push(new URL(request.url()).pathname);
  page.on('request', record);
  if (guest) await page.context().clearCookies();
  await page.setViewportSize({ width: guest ? 320 : 390, height: 844 });
  await Promise.all([
    page.waitForResponse(response => response.url() === origin + '/api/matches/encounters' && response.ok()),
    page.goto(origin + (guest ? '/guest?tab=input' : '/matches'))
  ]);
  if (!guest) {
    await summary.filter({ hasText: /7連勝/ }).waitFor();
    const text = (await summary.innerText()).replace(/\s/g, '');
    for (const expected of ['12勝13敗', '48%', '7連勝']) assert.ok(text.includes(expected), text);
  }
  await page.getByRole('button', { name: /^使用デッキ / }).click();
  await dialog.getByRole('button', { name: /^エルフ（/ }).waitFor();
  assert.equal(await ranking.count(), 0);
  const chooseOther = async deck => {
    const trigger = dialog.getByRole('button', {name:new RegExp('^'+deck.class_name+'（')});
    if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
    const group = dialog.locator('section').filter({has: page.getByRole('button',{name:deck.name, exact:true})});
    assert.equal((await group.getByRole('button').last().innerText()).trim(), deck.name);
    await button(dialog,deck.name).click();
  };
  await chooseOther(others[2]);
  assert.equal(await page.locator('[name=my_archetype_id]').inputValue(),others[2].id);
  if (!guest) {
    const build = page.locator('[name=my_build_id]');
    assert.equal(await build.inputValue(), '');
    await build.selectOption('new');
    const create = page.getByRole('dialog', { name:'新しい構築を登録' });
    await create.getByText(others[2].name, { exact:true }).waitFor();
    await button(create, 'キャンセル').click();
  }
  await opponent.click();
  await ranking.waitFor();
  assert.equal(await ranking.getByRole('button').count(), 4);
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.match(await ranking.getByRole('button', { name: new RegExp(a.name) }).innerText(), /20/);
  const shortcut = ranking.getByRole('button', { name: new RegExp(b.name) });
  assert.match(await shortcut.innerText(), /23\.5%/);
  await shortcut.click();
  assert.equal(await page.locator('[name=opponent_archetype_id]').inputValue(), b.id);
  await opponent.click();
  await dialog.getByRole('button', { name: /^エルフ（/ }).click();
  await button(dialog, decks[3].name).click();
  assert.equal(await page.locator('[name=opponent_archetype_id]').inputValue(), decks[3].id);
  await opponent.click();
  await chooseOther(others[3]);
  assert.equal(await page.locator('[name=opponent_archetype_id]').inputValue(),others[3].id);
  if (guest) {
    for (const [result, score, percent] of [['勝ち', /1勝\s*0敗/, /100%/], ['勝ち', /2勝\s*0敗/, /100%/], ['負け', /2勝\s*1敗/, /66\.7%/]]) {
      await button(page, result).click();
      await button(page, '入力を試す').click();
      await summary.filter({ hasText: score }).waitFor();
      const text = await summary.innerText();
      assert.match(text, percent);
      assert.equal(text.includes('2連勝'), /2勝\s*0敗/.test(text));
    }
    await page.reload();
    await summary.filter({ hasText: /2勝\s*1敗/ }).waitFor();
  }
  assert.equal(requests.includes('/api/matches/today'), !guest);
  page.off('request', record);
  await checkLayout(page);
  console.log('PASS: opponent shortcuts, class selection and JST day summary for ' + (guest ? 'guest' : 'member'));
}

async function checkUsage(page, state) {
  const url = origin + '/admin/usage';
  const summary = page.getByRole('region', { name: '期間の集計' });
  const text = async () => (await summary.innerText()).replace(/[\s,]/g, '');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + '/admin', { waitUntil: 'networkidle' });
  const link = page.getByRole('link', { name: /利用状況/ });
  assert.equal(await link.getAttribute('href'), '/admin/usage');
  assert.deepEqual(state.usageDays, [], 'no usage prefetch on admin home');
  await link.click();
  await page.getByRole('heading', { name: '利用状況', level: 1 }).waitFor();
  for (const [days, width, users, matches] of [[28, 390, 33, 2801], [7, 1365, 26, 701], [90, 320, 54, 8971]]) {
    await page.setViewportSize({ width, height: 844 });
    if (days !== 28) {
      await page.getByRole('link', { name: days + '日間', exact: true }).click();
      await page.waitForURL(url + '?days=' + days);
    }
    await summary.filter({ hasText: new RegExp(users + '\\s*人') }).waitFor();
    assert.equal(await page.getByRole('link', { name: days + '日間', exact: true }).getAttribute('aria-current'), 'page');
    assert.ok((await text()).includes(String(matches)), 'selected period record count');
    const overview = (await page.locator('main').innerText()).replace(/\s/g, '');
    assert.match(overview, /本日3人・12件2027\/01\/01/);
    const otherTable = page.getByRole('table', {name:'クラス別のその他登録件数と割合'});
    assert.equal(await otherTable.locator('tbody tr').count(),7);
    const witch = (await otherTable.getByRole('row',{name:/ウィッチ/}).innerText()).replace(/\s/g,'');
    assert.match(witch,/ウィッチ20%2\/10件5%1\/20件/);
    assert.match((await otherTable.getByRole('row',{name:/合計/}).innerText()).replace(/[\s,]/g,''), new RegExp('21/'+matches+'件.*6/'+matches+'件'));
    assert.match(overview, /前期からの継続率54\.1%/);
    await checkLayout(page);
    await page.screenshot({ path: path.join(output, 'usage-' + days + '.png'), fullPage: true });
  }
  const trend = page.getByRole('region', { name: '日別推移' });
  const slider = trend.getByRole('slider', { name: '日別推移の日付' });
  await button(trend, '登録件数').click();
  await slider.press('End');
  assert.match(await slider.getAttribute('aria-valuetext'), /12\/31\s*120件/);
  await button(trend, '前日').click();
  assert.match(await slider.getAttribute('aria-valuetext'), /12\/30\s*110件/);
  await button(trend, '翌日').click();
  await button(trend, '初回').click();
  assert.match(await slider.getAttribute('aria-valuetext'), /12\/31\s*1人/);
  const detail = trend.locator('details').filter({ hasText: '日別の数値を見る' });
  await detail.locator('summary').click();
  assert.equal(await detail.locator('tbody tr:visible').count(), 90);
  const dates = detail.locator('tbody time');
  assert.equal(await dates.first().getAttribute('datetime'), '2026-12-31');
  assert.equal(await dates.last().getAttribute('datetime'), '2026-10-03');
  await checkLayout(page);
  assert.deepEqual(state.usageDays, [28, 7, 90]);
  state.usageMode = 'error';
  await page.goto(url);
  await button(page, '再読み込み').waitFor();
  assert.equal(await summary.count(), 0);
  assert.doesNotMatch(await page.locator('main').innerText(), /synthetic private error/);
  state.usageMode = 'empty';
  await button(page, '再読み込み').click();
  await summary.waitFor();
  assert.match(await text(), /0人/);
  await page.getByText(/前期の登録者がいないため/).waitFor();
  assert.doesNotMatch(await page.locator('main').innerText(), /NaN|Infinity/);
  state.usageMode = 'normal';
  state.admin = false;
  await page.goto(url);
  await page.waitForURL(origin + '/', { waitUntil: 'networkidle' });
  assert.equal(await summary.count(), 0);
  assert.deepEqual(state.usageDays, [28, 7, 90, 28, 28], 'a revoked admin must not read usage');
  console.log('PASS: admin usage periods, daily rows, three widths, retry, empty data and role revocation');
}

async function checkAdmin(page) {
  const filter = button(page, '分析条件を変更');
  const apply = button(page, '表示');
  await page.goto(origin + '/analysis?scope=all');
  await page.getByText('勝率集計: 対戦相手反転込み', { exact: false }).waitFor();
  assert.match(await page.locator('main').innerText(), /対象登録戦績: 20件/);
  assert.equal(await button(page, '環境と比較').count(), 0);
  await filter.click();
  assert.equal(await page.getByLabel('開始日時の時刻（日本時間）', { exact: true }).inputValue(), '00:00');
  assert.equal(await page.getByLabel('終了日時の時刻（日本時間）', { exact: true }).inputValue(), '23:59');
  await page.getByLabel('開始日時の日付', { exact: true }).fill('2026-09-05');
  await page.getByLabel('終了日時の日付', { exact: true }).fill('2026-09-05');
  await Promise.all([page.waitForURL(/playedFrom=/), apply.click()]);
  const dateParams = new URL(page.url()).searchParams;
  assert.equal(dateParams.get('playedFrom'), '2026-09-05T00:00');
  assert.equal(dateParams.get('playedTo'), '2026-09-05T23:59');
  const card = page.locator('[data-summary-row="' + a.id + '"]');
  assert.match(await card.innerText(), /60%/);
  await page.screenshot({ path: path.join(output, 'analysis-desktop.png'), fullPage: true });
  await filter.click();
  await page.selectOption('select[name=winRateMode]', 'direct');
  await Promise.all([page.waitForURL(/winRateMode=direct/), apply.click()]);
  assert.match(await card.innerText(), /50%/);
  await filter.click();
  await page.selectOption('select[name=winRateMode]', 'combined');
  await page.getByRole('button', { name: /^使用デッキ / }).click();
  const dialog = page.getByRole('dialog', { name: '使用デッキを選択' });
  await dialog.getByRole('button', { name: /^ドラゴン（/ }).click();
  await dialog.getByRole('checkbox', { name: b.name }).check();
  await button(dialog, '決定').click();
  await page.selectOption('select[name=turnOrder]', 'second');
  await Promise.all([page.waitForURL(/winRateMode=combined/), apply.click()]);
  assert.match(await page.locator('main').innerText(), /対象登録戦績: 10件/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(output, 'analysis-mobile.png'), fullPage: true });
  await checkLayout(page);
  await page.goto(`${origin}/admin/weekly-report?start=2026-09-05&end=2026-09-05`);
  const json = JSON.parse(await page.locator('textarea[readonly]').first().inputValue());
  assert.equal(json.summary.totalMatches, 20);
  assert.equal(json.myDeckWinRates.find(row => row.deckName === '人形AFネメシス').environmentWinRate, 60);
  const tier = json.tierCandidates.find(row => row.deckName === '人形AFネメシス');
  assert.deepEqual([tier.matches, tier.directMatches, tier.reversedMatches, tier.winRate, tier.suggestedTier], [20, 10, 10, 60, 'Tier1']);
  assert.doesNotMatch(JSON.stringify(json), /"(?:shareChange|winRateChange|deckAWinRateChange|strengthScore|metaPresence)":/);
  assert.equal(tier.previousMatches, 0);
  assert.equal(tier.previousWinRate, null);
  assert.equal(tier.isWinRateComparisonReliable, false);
  const tierBlock = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Tier候補', exact: true }) });
  const adjustment = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Tier手動調整', exact: true }) });
  for (const area of [tierBlock, adjustment]) {
    assert.match(await area.innerText(), /評価対象：20戦/);
    assert.match(await area.innerText(), /使用側10戦 \/ 相手側10戦/);
    assert.match(await area.innerText(), /環境勝率：60%/);
  }
  assert.doesNotMatch(await tierBlock.innerText(), /Strength Score/);
  assert.match(await adjustment.innerText(), /Strength Score：81.5/);
  assert.match(await page.locator('main').innerText(), /登録試合数\s+20/);
  await page.screenshot({ path: path.join(output, 'report-mobile.png'), fullPage: true });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1440, height: 1000 });
  const changes = page.locator('section').filter({ has: page.getByRole('heading', { name: '前期間からの環境変化', level: 2, exact: true }) });
  assert.match(await changes.innerText(), /遭遇率上昇 参考値[\s\S]*人形AFネメシス \+50%/);
  assert.doesNotMatch(await changes.innerText(), /pt/);
  const block = page.locator('section').filter({ has: page.getByRole('heading', { name: 'デッキ別の環境勝率', exact: true }) });
  const opponentBlock = page.locator('section').filter({ has: page.getByRole('heading', { name: 'ランクマで多く当たったデッキ', exact: true }) });
  assert.doesNotMatch(await block.innerText(), /pt/);
  assert.doesNotMatch(await opponentBlock.innerText(), /pt/);
  await block.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(output, 'report-desktop.png'), fullPage: true });
  const control = adjustment.locator('label').filter({ hasText: '人形AFネメシス' });
  await control.locator('select').selectOption('Tier2');
  assert.doesNotMatch(await tierBlock.innerText(), /自動Tier候補|最終Tier/);
  const tier2Column = tierBlock.locator('div.rounded-md').filter({ has: page.getByRole('heading', { name: 'Tier2', exact: true }) });
  assert.match(await tier2Column.innerText(), /人形AFネメシス/);
  const adjustedJson = JSON.parse(await page.locator('textarea[readonly]').first().inputValue());
  assert.equal(adjustedJson.tierCandidates.find(row => row.deckName === '人形AFネメシス').finalTier, 'Tier2');
  assert.deepEqual(await tierBlock.locator('h3').allTextContents(), ['Tier1', 'Tier2', 'Tier3', 'Tier4']);
  await control.locator('select').selectOption('評価保留');
  assert.doesNotMatch(await tierBlock.innerText(), /人形AFネメシス|評価保留/);
  assert.equal(await control.locator('select').inputValue(), '評価保留');
  const heldJson = JSON.parse(await page.locator('textarea[readonly]').first().inputValue());
  assert.deepEqual(heldJson.tierCandidates.find(row => row.deckName === '人形AFネメシス'), { ...tier, finalTier: '評価保留' });
  await control.locator('select').selectOption('Tier4');
  const tier4Column = tierBlock.locator('div.rounded-md').filter({ has: page.getByRole('heading', { name: 'Tier4', exact: true }) });
  assert.match(await tier4Column.innerText(), /人形AFネメシス/);
  await tierBlock.screenshot({ path: path.join(output, 'tier-desktop.png') });
  await page.getByRole('button', { name: 'AI用プロンプトをコピー', exact: true }).click();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /総登録試合数として合計しない/);
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /ptやポイント差を使わず/);
  await checkLayout(page);
  console.log('PASS: scope, dates, deck and turn filters, report JSON, scores, overrides, prompt clipboard and no PNG');
}

async function run() {
  const { api, state } = currentFixture();
  fs.mkdirSync(output, { recursive: true });
  const browser = await loadChromium().launch(launchOptions());
  let app, log;
  try {
    api.listen(54329, '127.0.0.1');
    await once(api, 'listening');
    log = fs.openSync(path.join(output,'server.log'), 'w');
    app = spawn(process.execPath, [require.resolve('next/dist/bin/next'), process.argv.includes('--dev') ? 'dev' : 'start',
      '--hostname', '127.0.0.1', '-p', '3217'], {
      windowsHide: true, stdio: ['ignore', log, log],
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NEXT_PUBLIC_SUPABASE_URL: apiOrigin,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-public-key', OPENAI_API_KEY: '' }
    });
    let ready = false;
    for (let i = 0; i < 180 && app.exitCode === null; i++) {
      try { if ((await fetch(origin + '/privacy', { redirect: 'error' })).ok) { ready = true; break; } } catch {}
      await delay(500);
    }
    assert.ok(ready && app.exitCode === null, 'local Next.js not ready, check build/browser-proof/server.log');
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1365, height: 844 },
      permissions: ['clipboard-read', 'clipboard-write'], reducedMotion: 'reduce', timezoneId: 'America/Los_Angeles' });
    context.setDefaultTimeout(45000);
    const session = { access_token: 'synthetic', refresh_token: 'fixture', expires_at: Math.floor(Date.now()/1000) + 3600,
      expires_in: 3600, token_type: 'bearer', user };
    await context.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'), url: origin }]);
    await checkHomeReads(context.request, state);
    const errors = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      // Block the optional Vercel Analytics development loader before any network traffic.
      if (url.href === 'https://va.vercel-scripts.com/v1/script.debug.js') return route.abort();
      errors.push('Unexpected browser origin ' + url.origin);
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await checkMember(page, state);
    await checkMatchInput(page, false);
    await page.setViewportSize({ width: 1365, height: 844 });
    state.admin = true;
    await checkAdmin(page);
    await require("./creator-live-browser.cjs").checkCreator(page, origin, state);
    await checkUsage(page, state);
    await checkMatchInput(page, true);
    await checkRenamedGuides(page);
    assert.deepEqual(errors, []);
    assert.deepEqual(state.unexpected, []);
    console.log('PASS: no unexpected API requests, browser errors or database writes');
  } finally {
    if (state.unexpected.length) console.error(state.unexpected);
    await browser.close();
    if (app) app.kill();
    if (api.listening) api.close();
    if (log !== undefined) fs.closeSync(log);
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
