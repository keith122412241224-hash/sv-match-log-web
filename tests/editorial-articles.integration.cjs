/* eslint-disable @typescript-eslint/no-require-imports */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {setup} = require('./match-mutations-db.cjs');

// Tiny synthetic, single-frame WebP. Tests run exclusively on the disposable in-memory database.
const webp = 'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
const article = {title:'テスト',summary:'概要',cover:null,blocks:[{type:'text',text:'本文'}]};

test('editorial drafts, publication, image visibility, revisions and optional weekly references', async t => {
  const {db,claim,ids} = await setup();
  t.after(() => db.close());
  const value = async (sql, args) => (await db.query('select public.'+sql+' as v', args)).rows[0].v;
  const manage = (action, slug=null, revision=null, content=null, confirmed=false) =>
    value('manage_editorial_article($1,$2,$3,$4,$5)',[action,slug,revision,content,confirmed]);
  const save = content => manage('save',null,null,content);
  const publish = (slug,rev) => manage('publish',slug,rev,null,true);
  const read = (slug=null) => value('get_editorial_articles($1)',[slug]);
  const photo = (id,preview=false) => value('read_editorial_image($1,$2)',[id,preview]);
  const upload = (data=webp) => value('save_editorial_image($1)',[data]);

  await claim(ids.a);
  const [cover, id, unused] = await Promise.all([upload(),upload(),upload()]);
  assert.equal(await photo(cover,true), webp);
  assert.equal(await photo(cover), null);
  await assert.rejects(upload('QUJD'), /WebP/);
  await assert.rejects(upload('A'.repeat(1398105)), /1MiB/);
  const wrongLength = Buffer.from(webp,'base64');
  wrongLength[4]++;
  await assert.rejects(upload(wrongLength.toString('base64')), /WebP/);
  const content = {...article,cover,blocks:[
    {type:'heading',text:'解説'},...article.blocks,{type:'image',id,alt:'構築'},
    {type:'youtube',id:'-3LUwCS04VQ'},
  ]};
  const {slug,revision} = await save(content);
  assert.match(slug,/^article-[0-9a-f-]{36}$/);
  assert.equal(revision,1);
  assert.deepEqual((await manage('read', slug)).draft,content);
  assert.equal((await manage('list'))[0].active,false);
  assert.equal(await read(slug),null);
  for (const user of [null,ids.b,'guest']) {
    await claim(user==='guest'?ids.a:user);
    if (user==='guest') await db.exec(`select set_config('request.jwt.claims','{"is_anonymous":true}',false)`);
    for (const action of ['list','save','read','publish','stop'])
      await assert.rejects(manage(action,slug,1,null,true),/admin_required|permission denied/);
    await assert.rejects(photo(id,true),/admin_required|permission denied/);
    await assert.rejects(upload(),/admin_required|permission denied/);
    await assert.rejects(db.exec('select * from private.editorial_articles'), /permission denied/);
    await assert.rejects(db.exec('select * from private.editorial_images'), /permission denied/);
    assert.equal(await photo(id),null);
    assert.deepEqual(await read(),[]);
  }

  await claim(ids.a);
  for (const bad of [{title:'　'}, {summary:'x'.repeat(301)}, {cover:randomUUID()}, {facts:{}},
    {blocks:[{type:'html',html:'<b>テスト</b>'}]}, {blocks:[{type:'youtube',id:'https://example.com/'}]},
    {blocks:[{type:'image',id:randomUUID(),alt:''}]}, {blocks:[{type:'text',text:'x',future:true}]},
    {blocks:Array(81).fill(article.blocks[0])},
    {blocks:Array.from({length:7},()=>({type:'stats',kind:'wins',slug:'2026-01-01-'+randomUUID()}))}]) {
    await assert.rejects(save({...article,...bad}));
  }
  const incomplete = await save({...article,blocks:[{type:'heading',text:'解説'}]});
  await assert.rejects(publish(incomplete.slug,1),/本文/);
  await assert.rejects(manage('publish',slug,1),/確認/);
  await assert.rejects(publish(slug,null),{code:'40001'});
  assert.equal((await publish(slug,1)).revision,2);
  await assert.rejects(manage('save',slug,1,article),{code:'40001'});
  const published = await read(slug);
  await manage('save',slug,2,{...article,title:'未公開の変更',cover:unused});
  await claim(null);
  assert.deepEqual(await read(slug),published);
  assert.deepEqual(published.blocks,content.blocks);
  assert.deepEqual((await read()).map(x=>[x.title,x.cover,x.blocks]),[[article.title,cover,undefined]]);
  assert.equal(await photo(id),webp);
  assert.equal(await photo(cover),webp);
  assert.equal(await photo(unused),null);
  await claim(ids.a);
  await assert.rejects(manage('stop',slug,3),/確認/);
  await publish(slug,3);
  assert.equal((await read(slug)).publishedAt,published.publishedAt);
  assert.equal(await photo(id),null);
  assert.equal(await photo(unused),webp);
  await manage('stop',slug,4,null,true);
  assert.equal(await read(slug),null);
  assert.equal(await photo(unused),null);
  assert.equal(await photo(unused,true),webp);

  const weekly = '2026-01-08-'+randomUUID();
  const stats = {type:'stats',kind:'wins',slug:weekly};
  const reference = await save({...article,blocks:[stats]});
  await assert.rejects(publish(reference.slug,1),/公開/);
  await db.exec('reset role');
  const run = randomUUID();
  await db.query(`insert into public.environment_review_runs(id,environment_id,as_of,snapshot,mode)
    values($1,$2,'2026-01-08','{}','manual')`,[run,ids.env]);
  await db.query(`insert into private.environment_reports(slug,environment_id,run_id,edition,source_at,source_payload,facts,period,draft,approved)
    values($1,$2,$3,gen_random_uuid(),now(),'{"restricted":true}','{"total":100}',
      tstzrange('2026-01-01','2026-01-08','[)'),'{}','{}')`,[weekly,ids.env,run]);
  await claim(ids.a);
  await publish(reference.slug,1);
  assert.deepEqual((await read(reference.slug)).blocks,[stats]);
  assert.ok(!JSON.stringify(await read(reference.slug)).includes('restricted'));
  await db.exec(`reset role; update private.environment_reports set approved=null,revision=revision+1;
    update private.editorial_images set uploaded_at=now()-interval '45 days'`);
  await claim(ids.a);
  assert.equal(await value('get_environment_reports($1)',[weekly]),null);
  await manage('save',reference.slug,2,{...article,title:'訂正',blocks:[stats]});
  await assert.rejects(publish(reference.slug,3),/公開/);
  await upload();
  assert.equal(await photo(unused,true),webp); // still referenced by a stopped article's draft
  assert.equal(await photo(id,true),null); // unreferenced for cleanup
});
