/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const path = require('node:path');
const { choose } = require('./deck-select-dialog.browser.cjs');

exports.verifySavedEdit = async ({ page, origin, output, db, ids, checks, calls, idle, failEdit, normalFault }) => {
  const read = async (sql, args) => {
    await idle();
    await db.exec('reset role');
    return (await db.query(sql, args)).rows;
  };
  const rows = () => read('select * from public.matches where user_id=$1 order by id', [ids.a]);
  const getNew = (after, before) => {
    const added = after.filter(row => !before.some(old => old.id === row.id));
    assert.equal(added.length, 1);
    return added[0];
  };
  const button = name => page.getByRole('button', { name, exact: true });
  const save = button('保存して続ける');
  const edit = button('修正する');
  const summary = page.locator('[aria-label="直前の戦績"]');
  const dialog = page.getByRole('dialog', { name: '戦績を編集', exact: true });
  const form = page.locator('form').filter({ has: save });
  const draft = () => form.evaluate(el => Object.fromEntries(new FormData(el)));
  const before = await rows();

  await page.goto(origin + '/matches', { waitUntil: 'networkidle' });
  assert.equal(await edit.count(), 0);
  await choose(page, '使用デッキ', 'デッキA', 'エルフ');
  await choose(page, '相手デッキ', 'デッキA', 'エルフ');
  await button('先攻').click();
  await button('勝ち').click();
  const started = Date.now();
  await save.click();
  await edit.waitFor();
  const elapsed = Date.now() - started;
  assert.equal(await dialog.count(), 0);
  assert.equal(await page.getByText('戦績を保存しました', { exact: true }).count(), 1);
  const first = getNew(await rows(), before);
  assert.match(await summary.innerText(), /デッキA 対 デッキA ／ 先攻 ／ 勝利/);

  // The next entry is deliberately different from the saved row and from the corrected row.
  await choose(page, '相手デッキ', 'デッキB', 'ロイヤル');
  await button('後攻').click();
  const unsaved = await draft();
  await page.waitForTimeout(4200); // The previous save toast expired after four seconds.
  assert.equal(await edit.isVisible(), true);
  await page.evaluate(() => { window.savedEditDocument = 'same document'; });
  await edit.click();
  await dialog.getByRole('button', { name: '変更を保存' }).waitFor();
  await dialog.getByRole('button', { name: '負け', exact: true }).click();
  await dialog.getByRole('button', { name: '編集をキャンセル' }).click();
  assert.deepEqual((await rows()).find(row => row.id === first.id), first);
  assert.deepEqual(await draft(), unsaved);

  await edit.click();
  await dialog.getByRole('button', { name: '変更を保存' }).waitFor();
  for (const label of ['使用デッキ', '相手デッキ']) {
    await dialog.getByRole('button', { name: new RegExp('^' + label + ' ') }).click();
    const picker = page.getByRole('dialog', { name: label + 'を選択', exact: true });
    await picker.getByRole('button', { name: /^ロイヤル（/ }).click();
    await picker.getByRole('button', { name: 'デッキB', exact: true }).click();
  }
  await dialog.getByRole('button', { name: '後攻' }).click();
  await dialog.getByRole('button', { name: '負け', exact: true }).click();
  failEdit(true);
  try {
    await dialog.getByRole('button', { name: '変更を保存' }).click();
    await dialog.getByRole('alert').filter({ hasText: 'local test write failure' }).waitFor();
    assert.deepEqual((await rows()).find(row => row.id === first.id), first);
  } finally { failEdit(false); }
  const writes = () => calls.filter(call => call.method === 'PATCH').length;
  const beforeWrites = writes();
  await dialog.getByRole('button', { name: '変更を保存' }).evaluate(b => { b.click(); b.click(); b.form.requestSubmit(); });
  await summary.getByText('戦績を更新しました').waitFor();
  assert.equal(writes(), beforeWrites + 1);
  assert.match(await summary.innerText(), /デッキB 対 デッキB ／ 後攻 ／ 敗北/);
  const afterEdit = await rows();
  assert.equal(afterEdit.length, before.length + 1);
  const corrected = afterEdit.find(row => row.id === first.id);
  assert.deepEqual([corrected.my_archetype_id, corrected.opponent_archetype_id, corrected.turn_order, corrected.result], [ids.arch2, ids.arch2, 'second', 'lose']);
  assert.deepEqual(await draft(), unsaved);
  assert.equal(await page.evaluate(() => window.savedEditDocument), 'same document');

  // Force date order and save order to disagree.
  await read("update public.matches set played_at='2099-01-01' where id=$1", [first.id]);
  await save.click();
  await summary.getByText('戦績を保存しました', { exact: true }).waitFor();
  const second = getNew(await rows(), afterEdit);
  assert.notEqual(first.id, second.id);
  for (const width of [390, 1365]) for (const theme of ['light', 'dark']) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByLabel('表示テーマ').selectOption(theme);
    await page.waitForFunction(t => document.documentElement.dataset.theme === t, theme);
    await edit.scrollIntoViewIfNeeded();
    assert.ok((await edit.boundingBox()).height >= 44);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: path.join(output, 'saved-' + width + '-' + theme + '.png'), fullPage: true, animations: 'disabled' });
    await edit.click();
    await dialog.getByRole('button', { name: '変更を保存' }).waitFor();
    assert.equal(await dialog.locator('[name=my_archetype_id]').inputValue(), second.my_archetype_id);
    await page.screenshot({ path: path.join(output, 'edit-' + width + '-' + theme + '.png'), animations: 'disabled' });
    await dialog.getByRole('button', { name: '編集をキャンセル' }).click();
  }
  await edit.click();
  await dialog.getByRole('button', { name: '負け', exact: true }).click();
  await dialog.getByRole('button', { name: '変更を保存' }).click();
  await summary.getByText('戦績を更新しました').waitFor();
  assert.equal((await rows()).find(row => row.id === second.id).result, 'lose');
  assert.equal((await rows()).length, before.length + 2);

  // A lost acknowledgement may have committed. Only its verified replay may restore the shortcut.
  normalFault.loseReply = true;
  await save.click();
  const recovery = page.getByRole('region', { name: '未確認の戦績保存' });
  await recovery.waitFor();
  assert.equal(await edit.count(), 0);
  const lost = getNew(await rows(), [...afterEdit, second]);
  await recovery.getByRole('button', { name: '保存状態を確認して再試行' }).click();
  await edit.waitFor();
  await edit.click();
  await dialog.getByRole('button', { name: '負け', exact: true }).click();
  await dialog.getByRole('button', { name: '変更を保存' }).click();
  await summary.getByText('戦績を更新しました').waitFor();
  const final = await rows();
  assert.equal(final.length, before.length + 3);
  assert.equal(final.find(row => row.id === lost.id).result, 'lose');
  checks.push('Saved ID, confirmed replay, independent draft, cancel, failed edit, single update, next-save targeting, four layouts; first save UI ' + elapsed + 'ms');
};
