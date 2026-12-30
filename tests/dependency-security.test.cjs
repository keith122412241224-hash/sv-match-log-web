/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'),assert=require('node:assert/strict'),sharp=require('sharp');

test('security update resolves one patched sharp for both Creator and Next image processing',()=>{
 assert.equal(sharp.versions.sharp,'0.35.5');assert.equal(sharp.versions.vips,'8.18.7');assert.equal(sharp.versions.rsvg,'2.63.2');
 const {createRequire}=require('node:module');const fromNext=createRequire(require.resolve('next/package.json'));assert.equal(fromNext('sharp'),sharp);
});
test('updated native decoder handles wide, tall, square and transparent PNG/JPEG/WEBP',async()=>{
 for(const [width,height]of [[1200,64],[64,1200],[256,256]])for(const format of ['png','jpeg','webp']){
  const bytes=await sharp({create:{width,height,channels:4,background:{r:40,g:90,b:180,alpha:0.25}}})[format]().toBuffer();
  const decoder=sharp(bytes,{limitInputPixels:24000000,animated:false,failOn:'warning'}),m=await decoder.metadata();assert.equal(m.width,width);assert.equal(m.height,height);assert.equal(m.format,format);if(format!=='jpeg')assert.equal(m.hasAlpha,true);assert.ok((await decoder.stats()).channels.length>=3);
 }
});
test('updated native decoder rejects broken input and images beyond the existing pixel limit',async()=>{
 await assert.rejects(sharp(Buffer.from('not an image'),{limitInputPixels:24000000,failOn:'warning'}).metadata());
 const huge=await sharp({create:{width:5000,height:5000,channels:3,background:'#fff'}}).png().toBuffer();
 await assert.rejects(sharp(huge,{limitInputPixels:24000000,animated:false,failOn:'warning'}).metadata(),/pixel limit/i);
 const bytes=await sharp({create:{width:256,height:256,channels:3,background:'#123456'}}).jpeg().toBuffer();
 await assert.rejects(sharp(bytes.subarray(0,Math.floor(bytes.length/2)),{failOn:'warning'}).stats());
});

test('the lockfile matches all declared dependencies and reviewed image and framework versions', () => {
  const pkg = require('../package.json');
  const { packages } = require('../package-lock.json');
  assert.equal(pkg.private, true);
  for (const group of ['dependencies', 'devDependencies']) {
    assert.deepEqual(packages[''][group], pkg[group]);
  }
  const expected = {
    sharp: '0.35.5', next: '15.5.28', 'eslint-config-next': '15.5.28',
    jsqr: '1.4.0', postcss: '8.5.23', fflate: '0.8.3'
  };
  for (const [name, version] of Object.entries(expected)) {
    assert.equal(packages['node_modules/' + name].version, version, name);
  }
  assert.equal(pkg.overrides.next.postcss, '$postcss');
  assert.equal(packages['node_modules/next/node_modules/postcss'], undefined);
});
