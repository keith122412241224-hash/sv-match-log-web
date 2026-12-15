/* eslint-disable @typescript-eslint/no-require-imports */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {NextRequest} = require('next/server');
const {renderToStaticMarkup} = require('react-dom/server');
const React = require('react');
const sharp = require('sharp');
const creator = require('../src/lib/creator/server');
const server = require('../src/lib/supabase/server');
const {POST} = require('../src/app/admin/editorial/api/route');
const {GET} = require('../src/app/api/report-images/[id]/route');
const {EditorialBody} = require('../src/components/environment/EditorialBody');
const {youtubeId, isArticleSlug} = require('../src/lib/editorial-article');
const {articleSources, listReports} = require('../src/lib/public-reports');

const site = 'https://example.org';
const post = (data, origin=site) => POST(new NextRequest(site+'/admin/editorial/api', {
  method:'POST', headers: data instanceof FormData ? {origin} : {origin,'content-type':'application/json'},
  body: data instanceof FormData ? data : JSON.stringify(data)
}));
const slug = 'article-'+randomUUID();
const weekly = '2026-12-05-'+randomUUID();

test('editorial changes are same-origin, admin-only, and require a confirmed, saved revision', async t => {
  let calls = 0;
  const mock = t.mock.method(creator,'creatorClient',async()=>{ throw new creator.CreatorError('admin',403); });
  assert.equal((await post({action:'list'},'https://example.net')).status,403);
  assert.equal(mock.mock.callCount(),0);
  assert.equal((await post({action:'list'})).status,403);
  mock.mock.mockImplementation(async()=>({client:{rpc:async(name,args)=>{
    assert.equal(name,'manage_editorial_article');
    assert.equal(args.p_content,null);
    assert.equal(args.p_confirmed,true);
    calls++; return {error:{code:'40001'}};
  }}}));
  for(const action of ['publish','stop']){
    const payload = {action, slug, revision:1};
    assert.equal((await post(payload)).status,400);
    assert.equal((await post({...payload,confirmed:true,content:{}})).status,400);
    assert.equal((await post({...payload,confirmed:true,slug:weekly})).status,400);
    assert.equal((await post({...payload,confirmed:true})).status,409);
  }
  assert.equal(calls,2);
});

test('image upload normalizes pixels and removes metadata, rejects SVG and withholds preview from readers',async t=>{
  const id = randomUUID();
  let stored;
  const client = {rpc:(name,params)=>{
    assert.equal(name,'save_editorial_image');
    stored = params.p_base64;
    return {data:id};
  }};
  const mock = t.mock.method(creator,'creatorClient',async()=>({client}));
  function upload(data) {
    const form = new FormData();
    form.append('image',new Blob([data],{type:'image/png'}),'test.png');
    return post(form);
  }
  assert.equal((await upload('<svg width="1" height="1" xmlns="http://www.w3.org/2000/svg"/>')).status,400);
  assert.equal(stored,undefined);
  const png = await sharp({create:{width:120,height:60,channels:3,background:'white'}}).withMetadata().png().toBuffer();
  assert.equal((await upload(png)).status,200);
  const info = await sharp(Buffer.from(stored,'base64')).metadata();
  assert.equal(info.format,'webp');
  assert.equal(info.width,120);
  assert.equal(info.exif,undefined);
  const get = query=>GET(new NextRequest(site+'/api/report-images/'+id+query),{params:Promise.resolve({id})});
  mock.mock.mockImplementation(async()=>{throw new creator.CreatorError('admin',403);});
  assert.equal((await get('?preview=1')).status,404);
  let visible=false;
  t.mock.method(server,'createSupabaseServerClient',async()=>({rpc:(name,args)=>{
    assert.equal(name,'read_editorial_image');
    assert.deepEqual(args,{p_id:id,p_preview:false});
    return {abortSignal:async()=>({data:visible?stored:null})};
  }}));
  assert.equal((await get('')).status,404);
  visible=true;
  const res = await get('');
  assert.equal(res.headers.get('content-type'),'image/webp');
  assert.match(res.headers.get('cache-control'),/no-store/);
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),Buffer.from(stored,'base64'));
});

test('standalone report escapes text, accepts YouTube URLs and contains no automatic charts',async()=>{
  assert.ok(isArticleSlug(slug)); assert.ok(!isArticleSlug(weekly));
  const video='-3LUwCS04VQ';
  for (const prefix of ['https://youtu.be/','https://www.youtube.com/watch?v=','https://youtube.com/shorts/'])
    assert.equal(youtubeId(prefix+video),video);
  assert.equal(youtubeId('https://youtube.com.example.com/watch?v='+video),null);
  const content={title:'Example',cover:null,blocks:[{type:'text',text:'<strong>abc</strong>'},{type:'youtube',id:video}]};
  assert.deepEqual(await articleSources(content),[]);
  const render=()=>renderToStaticMarkup(React.createElement(EditorialBody,{content,sources:[]}));
  const body=render();
  assert.match(body,/&lt;strong&gt;abc/);
  assert.match(body,/youtube-nocookie\.com\/embed\/-3LUwCS04VQ/);
  assert.doesNotMatch(body,/TOP5|Tier表|<table/);
  content.blocks.push({type:'stats',slug:weekly,kind:'wins'});
  assert.equal(render(),body);
});

test('published articles join the archive by date and stopped source data is omitted',async t=>{
  const calls=[];
  t.mock.method(server,'createSupabaseServerClient',async()=>({rpc:(name,args)=>{
    calls.push([name,args.p_slug]);
    const data = args.p_slug ? null : name==='get_environment_reports'
      ? [{slug:weekly,publishedAt:'2026-12-05T00:00:00Z'}] : [{slug,publishedAt:'2026-12-15T00:00:00Z'}];
    return {abortSignal:async()=>({data})};
  }}));
  assert.deepEqual((await listReports()).map(r=>r.slug),['2026-12-15-deck-comparison',slug,weekly]);
  const stats={type:'stats',slug:weekly,kind:'wins'};
  assert.deepEqual(await articleSources({blocks:[stats,stats]}),[]);
  assert.deepEqual(calls.filter(c=>c[1]),[['get_environment_reports',weekly]]);
});
