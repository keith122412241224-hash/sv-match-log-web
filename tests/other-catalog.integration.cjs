/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const test = require('node:test');
const { setup, ids } = require('./match-mutations-db.cjs');
const { SHADOWVERSE_CLASSES } = require('../src/lib/constants');

test('activate the seven existing Other slots without replacing IDs or changing retired standard decks', async t => {
  let prior;
  const { db, claim } = await setup({ beforeMigration: async (db, file) => {
    if (!file.endsWith('_class_other_decks.sql')) return;
    const sql = `insert into public.deck_archetypes(name,class_name,sort_order,is_active,is_other,environment_name)
      select 'その他' || c,c,999,false,true,'旧環境' from unnest($1::text[]) c returning id,name`;
    prior = (await db.query(sql,[SHADOWVERSE_CLASSES])).rows;
    await db.exec("insert into public.deck_archetypes(name,class_name,is_active) values('旧型','ドラゴン',false)");
  }});
  t.after(() => db.close());
  assert.equal(prior.length,7);
  await claim(null);
  const active = await db.query('select id,name from public.deck_archetypes where is_other and is_active order by name');
  assert.deepEqual(new Map(active.rows.map(r=>[r.id,r.name])),new Map(prior.map(r=>[r.id,r.name])));
  await claim(ids.a);
  assert.equal((await db.query("select is_active from public.deck_archetypes where name='旧型'")).rows[0].is_active,false);
  for (const change of ["name='別名'", "class_name='ウィッチ'", "environment_name='別環境'", "is_other=false", "is_active=false"]) {
    await assert.rejects(db.query("update public.deck_archetypes set "+change+" where name='その他エルフ'"), {code:'23514'});
  }
  await assert.rejects(db.exec("insert into public.deck_archetypes(name,class_name) values ('その他ウィッチ','ネメシス')"),{code:'23514'});
  await assert.rejects(db.exec("insert into public.deck_archetypes(name,class_name,is_other) values ('その他ウィッチ','ウィッチ',true)"),{code:'23514'});
  await db.exec("update public.deck_archetypes set name='通常更新' where name='デッキA'");
  assert.equal((await db.query("select count(*)::int as n from public.deck_archetypes where name='通常更新'")).rows[0].n,1);
  await db.exec("reset role");
  await assert.rejects(db.exec("delete from public.deck_archetypes where is_other"),{code:'23514'});
});
