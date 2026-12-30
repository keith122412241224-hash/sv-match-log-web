/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const path = require('node:path');
const { choose } = require('./deck-select-dialog.browser.cjs');

exports.verifyRecentDecks = async ({ page, origin, output, db, ids, checks, idle, normalFault, context, cookie, session, bToken }) => {
  const key = 'svml:recent-decks:v1:user:' + ids.a;
  const guestKey = 'svml:recent-decks:v1:guest';
  const c = '00000000-0000-4000-8000-000000003001';
  const d = '00000000-0000-4000-8000-000000003002';
  const read = async (sql, args) => { await idle(); await db.exec('reset role'); return db.query(sql, args); };
  for (const [id, name, cls] of [[c,'デッキC','ドラゴン'],[d,'デッキD','ビショップ']]) {
    await read('insert into public.deck_archetypes(id,name,class_name) values($1,$2,$3)', [id,name,cls]);
  }
  const goto = route => page.goto(origin + route, {waitUntil:'networkidle'});
  const button = name => page.getByRole('button', { name, exact:true });
  const picker = label => page.getByRole('dialog', { name:label+'を選択',exact:true });
  const recent = page.getByRole('region', {name:'最近使用したデッキ'});
  const open = (label = '使用デッキ') => page.getByRole('button',{name:new RegExp('^'+label+' ')}).click();
  const history = (k = key) => page.evaluate(k => {
    const rows = JSON.parse(localStorage.getItem(k));
    return rows && { ids:rows.map(row=>row.deckId), matchId:rows[0]?.matchId };
  },k);
  const names = () => recent.getByRole('button').allTextContents();
  async function save() {
    const prior = (await history())?.matchId;
    await button('保存して続ける').click();
    await page.waitForFunction(([k, id]) => {
      const rows = JSON.parse(localStorage.getItem(k)); return rows?.length && rows[0].matchId !== id;
    }, [key,prior ?? null]);
    await button('修正する').waitFor();
  }

  await goto('/matches');
  await page.evaluate(keys => keys.forEach(k => localStorage.removeItem(k)),[key,guestKey]);
  await open();
  assert.equal(await recent.count(),0);
  await picker('使用デッキ').getByRole('button',{name:'閉じる'}).click();
  await choose(page,'使用デッキ','デッキA','エルフ');
  assert.equal(await history(),null);
  await save();
  await button('修正する').click();
  const edit = page.getByRole('dialog',{name:'戦績を編集',exact:true});
  await edit.getByRole('button',{name:/^使用デッキ /}).click();
  assert.equal(await recent.count(),0);
  await picker('使用デッキ').getByRole('button',{name:/^ロイヤル（/}).click();
  await picker('使用デッキ').getByRole('button',{name:'デッキB',exact:true}).click();
  await edit.getByRole('button',{name:'変更を保存'}).click();
  await page.getByText('戦績を更新しました',{exact:true}).waitFor();
  assert.deepEqual((await history()).ids,[ids.arch2]);

  await choose(page,'使用デッキ','デッキC','ドラゴン');
  normalFault.failWrite = true;
  await button('保存して続ける').click();
  const retry = button('保存状態を確認');
  await retry.waitFor();
  assert.deepEqual((await history()).ids,[ids.arch2]);
  normalFault.failWrite = false;
  normalFault.loseReply = true;
  await retry.click();
  await button('この内容で再送').waitFor();
  const lostReply = page.waitForResponse(r => r.request().headers()['next-action'] && r.request().method() === 'POST');
  await button('この内容で再送').click();
  await lostReply;
  await retry.waitFor();
  assert.deepEqual((await history()).ids,[ids.arch2]);
  await retry.click();
  await button('修正する').waitFor();
  assert.deepEqual((await history()).ids,[c,ids.arch2]);
  await choose(page,'使用デッキ','デッキD','ビショップ');
  await button('保存してホームへ').click();
  await page.waitForURL(origin+'/');
  await goto('/matches');
  await page.reload({waitUntil:'networkidle'});
  assert.equal(await page.locator('[name=my_archetype_id]').inputValue(),d);
  for (const width of [390,1365]) for (const theme of ['light','dark']) {
    await page.setViewportSize({width,height:844});
    await page.getByLabel('表示テーマ').selectOption(theme);
    await open();
    assert.deepEqual(await names(),['デッキD','デッキC','デッキB']);
    assert.equal(await recent.locator('img').count(),3);
    assert.ok((await recent.getByRole('button').first().boundingBox()).height >= 44);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({path:path.join(output,'recent-'+width+'-'+theme+'.png'),animations:'disabled'});
    await picker('使用デッキ').getByRole('button',{name:'閉じる'}).click();
  }
  await open(); await recent.getByRole('button',{name:'デッキB'}).click();
  assert.equal(await picker('使用デッキ').count(),0);
  assert.deepEqual((await history()).ids,[d,c,ids.arch2]);
  await save();
  assert.deepEqual((await history()).ids,[ids.arch2,d,c]);
  await open('相手デッキ'); assert.equal(await recent.count(),0);
  await picker('相手デッキ').getByRole('button',{name:'閉じる'}).click();
  await read('update public.deck_archetypes set is_active=false where id=$1',[c]);
  await goto('/matches'); await open();
  assert.deepEqual(await names(),['デッキB','デッキD']);
  await picker('使用デッキ').getByRole('button',{name:'閉じる'}).click();

  await goto('/guest');
  await button('戦績入力').click();
  await open(); assert.equal(await recent.count(),0);
  await picker('使用デッキ').getByRole('button',{name:'閉じる'}).click();
  await choose(page,'使用デッキ','デッキA','エルフ');
  await button('入力を試す').click();
  await open(); assert.deepEqual(await names(),['デッキA']);
  assert.deepEqual((await history(guestKey)).ids,[ids.arch]);
  assert.deepEqual((await history()).ids,[ids.arch2,d,c]);

  // Switch synthetic sessions in the same browser storage.
  const other = { ...session, access_token:bToken, user:{ ...session.user, id:ids.b } };
  await context.addCookies([{ ...cookie, value:'base64-'+Buffer.from(JSON.stringify(other)).toString('base64url') }]);
  await goto('/matches'); await open();
  assert.equal(await recent.count(),0);
  await picker('使用デッキ').getByRole('button',{name:'閉じる'}).click();
  await button('保存して続ける').click(); await button('修正する').waitFor();
  assert.equal((await history('svml:recent-decks:v1:user:'+ids.b)).ids.length,1);
  assert.deepEqual((await history()).ids,[ids.arch2,d,c]);
  await context.addCookies([cookie]);
  await goto('/matches');
  // A copied tab confirms a lost reply. Another tab saves B. The original tab
  // still has A pending and must not promote it again when it gets the same acknowledgement.
  await page.evaluate(k=>localStorage.removeItem(k),key);
  await choose(page,'使用デッキ','デッキA','エルフ');
  normalFault.loseReply = true;
  await button('保存して続ける').click(); await retry.waitFor();
  const pendingKey = 'svml:pending-match:'+ids.a;
  const pending = await page.evaluate(k=>sessionStorage.getItem(k),pendingKey);
  const tab = await context.newPage();
  try {
    await tab.goto(origin+'/matches',{waitUntil:'networkidle'});
    await tab.evaluate(([k,v])=>sessionStorage.setItem(k,v),[pendingKey,pending]);
    await tab.reload({waitUntil:'networkidle'});
    await tab.getByRole('button',{name:'保存状態を確認'}).click();
    await tab.getByRole('button',{name:'修正する'}).waitFor();
    assert.deepEqual((await history()).ids,[ids.arch]);
    await choose(tab,'使用デッキ','デッキB','ロイヤル');
    await tab.getByRole('button',{name:'保存して続ける'}).click();
    await tab.waitForFunction(([k,id])=>JSON.parse(localStorage.getItem(k))[0].deckId===id,[key,ids.arch2]);
    const latest = await history();
    const count = await read('select count(*) from public.matches where user_id=$1',[ids.a]);
    await retry.click(); await button('修正する').waitFor();
    assert.deepEqual(await history(),latest);
    assert.deepEqual(latest.ids,[ids.arch2,ids.arch]);
    assert.deepEqual((await read('select count(*) from public.matches where user_id=$1',[ids.a])).rows,count.rows);
    await button('修正する').click();
    await edit.getByRole('button',{name:/^使用デッキ /}).click();
    await picker('使用デッキ').getByRole('button',{name:/^ビショップ（/}).click();
    await picker('使用デッキ').getByRole('button',{name:'デッキD',exact:true}).click();
    await edit.getByRole('button',{name:'変更を保存'}).click();
    await page.getByText('戦績を更新しました',{exact:true}).waitFor();
    assert.equal((await history()).matchId,latest.matchId);
    assert.equal((await history()).ids[0],ids.arch2);

    await page.evaluate(k=>localStorage.removeItem(k),key);
    await choose(page,'使用デッキ','デッキA','エルフ');
    await Promise.all([page,tab].map(p=>p.getByRole('button',{name:'保存して続ける'}).click()));
    await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.length===2,key);
    const newest = (await read('select my_archetype_id from public.matches where user_id=$1 and request_id is not null order by created_at desc,id desc limit 2',[ids.a])).rows;
    assert.deepEqual((await history()).ids,newest.map(row=>row.my_archetype_id));
  } finally { await tab.close(); }
  checks.push('Two tabs: lost response + duplicated pending replay, stale correction and simultaneous saves preserve the latest DB order');
  await goto('/matches');
  await choose(page,'使用デッキ','デッキA','エルフ');
  await save();
  const savedId = (await history()).matchId;
  const countMatches = async () => Number((await read('select count(*) from public.matches where user_id=$1',[ids.a])).rows[0].count);
  const initialCount = await countMatches();
  const guestCount = () => page.evaluate(() => JSON.parse(localStorage.getItem('svml:guest-matches:v1') || '[]').length);
  const initialGuests = await guestCount();
  const keys = [key, guestKey];
  const holder = await context.newPage();
  try {
    await holder.goto(origin+'/privacy');
    await holder.evaluate(keys => Promise.all(keys.map(key => new Promise(acquired => {
      navigator.locks.request(key, () => new Promise(release => {
        (window.releaseHistoryLocks ??= []).push(release);
        acquired();
      }));
    }))), keys);
    const snapshot = () => holder.evaluate(keys => keys.map(k => localStorage.getItem(k)), keys);
    const original = await snapshot();
    await new Promise(resolve => setTimeout(resolve, 10000));

    // Edit the actual most recent row so an uncancelled correction would modify history.
    await choose(page,'相手デッキ','デッキB','ロイヤル');
    await button('後攻').click();
    const draft = () => page.locator('form').filter({has:button('保存して続ける')})
      .evaluate(form => Object.fromEntries(new FormData(form)));
    const nextDraft = await draft();
    await button('修正する').click();
    await edit.getByRole('button',{name:/^使用デッキ /}).click();
    await picker('使用デッキ').getByRole('button',{name:/^ロイヤル（/}).click();
    await picker('使用デッキ').getByRole('button',{name:'デッキB',exact:true}).click();
    await edit.getByRole('button',{name:'変更を保存'}).click();
    await page.getByText('戦績を更新しました',{exact:true}).waitFor({timeout:4000});
    assert.equal((await read('select my_archetype_id from public.matches where id=$1',[savedId])).rows[0].my_archetype_id,ids.arch2);
    assert.deepEqual(await draft(),nextDraft);
    assert.equal(await countMatches(),initialCount);
    assert.deepEqual(await snapshot(),original);

    const summary = page.locator('[aria-label="直前の戦績"]');
    await button('保存して続ける').click();
    await summary.getByText('戦績を保存しました',{exact:true}).waitFor({timeout:4000});
    await button('修正する').click();
    assert.equal(await edit.locator('[name=turn_order]').inputValue(),'second');
    await edit.getByRole('button',{name:'編集をキャンセル'}).click();
    // Send both a click and a direct form submission during the real replay's lock wait.
    async function retryWhileSubmitting(nextAction) {
      await Promise.all([page.evaluate(async ({key,nextAction}) => {
        const deadline = performance.now()+4000;
        while (!(await navigator.locks.query()).pending.some(lock => lock.name === key)) {
          if (performance.now() > deadline) throw Error('Recovery never queued for the history lock');
          await new Promise(resolve => setTimeout(resolve, 5));
        }
        const submit = document.querySelector('button[name=next_action][value='+nextAction+']');
        submit.click();
        submit.form.requestSubmit(submit);
      },{key,nextAction}), retry.click()]);
    }
    await button('勝ち').click();
    normalFault.loseReply = true;
    await button('保存して続ける').click();
    await retry.waitFor();
    assert.equal(await countMatches(),initialCount+2);
    await button('負け').click();
    normalFault.failWrite = true;
    try { await retryWhileSubmitting('home'); }
    finally { normalFault.failWrite = false; }
    await button('修正する').waitFor({timeout:4000});
    assert.equal(await countMatches(),initialCount+2);
    assert.equal(await retry.count(),0);
    assert.equal(await page.locator('[name=result]').inputValue(),'lose');
    assert.match(await summary.innerText(),/勝利/);
    await button('修正する').click();
    assert.equal(await edit.locator('[name=result]').inputValue(),'win');
    await edit.getByRole('button',{name:'編集をキャンセル'}).click();
    normalFault.loseReply = true;
    await button('保存してホームへ').click();
    await retry.waitFor();
    await retryWhileSubmitting('continue');
    await page.waitForURL(origin+'/',{timeout:4000});
    assert.equal(await countMatches(),initialCount+3);

    await goto('/guest');
    await button('戦績入力').click();
    await choose(page,'使用デッキ','デッキB','ロイヤル');
    await button('入力を試す').evaluate(submit => {
      submit.click();
      submit.click();
      submit.form.requestSubmit(submit);
    });
    await page.getByRole('status').filter({hasText:'戦績を保存しました'}).waitFor({timeout:4000});
    assert.equal(await guestCount(),initialGuests+1);
    assert.equal(await countMatches(),initialCount+3);
    assert.deepEqual(await snapshot(),original);
    const pending = await holder.evaluate(async keys =>
      (await navigator.locks.query()).pending.filter(lock => keys.includes(lock.name)).length, keys);
    assert.equal(pending,0);
    // Reacquire behind any already queued writer before comparing both histories.
    await holder.evaluate(async keys => {
      window.releaseHistoryLocks.forEach(release => release());
      await Promise.all(keys.map(key => navigator.locks.request(key, () => {})));
    },keys);
    assert.deepEqual(await snapshot(),original);
    await button('入力を試す').click();
    await page.waitForFunction(([key,id]) => JSON.parse(localStorage.getItem(key))[0].deckId === id,[guestKey,ids.arch2]);
    assert.equal(await guestCount(),initialGuests+2);
    await goto('/matches');
    await save();
    assert.equal(await countMatches(),initialCount+4);
    checks.push('Member edit/draft, continue, lost reply/retry, home and guest save while another tab held both history locks for over 10s; no queued/late writes, exact row counts, both histories resumed');
  } finally { await holder.close(); }
  await page.evaluate(k => { localStorage.setItem(k,'{'); },key);
  await open(); assert.equal(await recent.count(),0);
  await picker('使用デッキ').getByRole('button',{name:'閉じる'}).click();
  await page.evaluate(k => {
    const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
    Storage.prototype.getItem = function (name) { if (name === k) throw Error('denied'); return get.call(this,name); };
    Storage.prototype.setItem = function (name,v) { if (name === k) throw Error('full'); return set.call(this,name,v); };
  },key);
  await button('保存して続ける').click(); await button('修正する').waitFor();
  await open(); assert.equal(await recent.count(),0);
  await picker('使用デッキ').getByRole('button',{name:'閉じる'}).click();
  checks.push('Recent decks: failed save, lost reply and confirmed replay, direct choice, corrected match, home/reload, inactive filtering, two accounts and guest, blocked storage, four layouts');
};
