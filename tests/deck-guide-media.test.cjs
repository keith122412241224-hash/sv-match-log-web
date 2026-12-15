/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { renderToStaticMarkup } = require('react-dom/server');
const { renderDeckGuide } = require('../src/app/reports/[slug]/DeckGuideMedia');

const article = [
  '結論文', '■ 724戦から見る、今の対戦環境', '集計値', 'ランプの例',
  '■ おすすめTier表｜19デッキ早見表', '凡例', '【S】デッキ名', '【A】', '【B】', '【C】',
  '「ほぼ無傷」の説明', '■ コンボエルフは、強さがSでもおすすめはB', '具体例',
  '■ 2つのTier表の読み方', '集計方法',
].join('\n\n');
const slug = '2026-12-12-d054cdc0-c782-4dd4-8359-ba4b1bfa5805';
const render = (id, text = article) => renderToStaticMarkup(renderDeckGuide(id, text));

test('the deck guide links each original chart and embeds the specified YouTube video once', () => {
  const html = render(slug);
  assert.equal(html.match(/<img /g)?.length, 4);
  for (const key of ['recommendations', 'strength', 'rotation', 'cost']) {
    const src = `/report-media/2026-12-12/${key}.webp`;
    assert.ok(fs.existsSync(path.join(__dirname, '../public', src)));
    assert.ok(html.includes(`href="${src}"`) && html.includes(`src="${src}"`));
  }
  assert.equal(html.match(/<iframe/g)?.length, 1);
  assert.ok(html.includes('src="https://www.youtube-nocookie.com/embed/Toli6LMpV08"'));
  assert.ok(html.includes('href="https://youtu.be/Toli6LMpV08"'));
});

test('other reports, including those on the same day, have no deck guide media', () => {
  assert.equal(render('2026-12-12-00000000-0000-4000-8000-000000000123'), '');
});

test('video chapter order, text grades and class links replace the automated weekly blocks', () => {
  const html = render(slug, article.replaceAll('\n', '\r\n'));
  let previous = -1;
  for (const marker of ['この3デッキ', 'recommendations.webp', '【S】デッキ名', 'strength.webp',
    'rotation.webp', 'クラス別', 'Toli6LMpV08?t=347', 'cost.webp', '約8万5,000', '<iframe']) {
    const position = html.indexOf(marker);
    assert.ok(position > previous, marker);
    previous = position;
  }
  assert.doesNotMatch(html, /<details[^>]* open|724戦|集計値|集計方法|2つのTier表/);
  assert.match(html,/Toli6LMpV08\?t=540/);
});

test('reformatting the underlying text index cannot reintroduce weekly tables', () => {
  const html = render(slug, '別の構成');
  assert.match(html,/recommendations\.webp/);
  assert.doesNotMatch(html,/19デッキの評価を文字で見る|TOP5|評価確定時/);
});

test('archive, full articles and social cards share the covers while only the guide omits the weekly data', async t => {
  const server = require('../src/lib/supabase/server');
  const { listReports, listWeeklyReports, articleSources } = require('../src/lib/public-reports');
  const { ReportList } = require('../src/components/environment/ReportList');
  const { default: Page, generateMetadata } = require('../src/app/reports/[slug]/page');
  const first='2026-12-05-1e27dfab-7304-40a0-923c-740f80610e51';
  const rows=[{slug,summary:'724戦',publishedAt:'2026-12-13T11:16:16Z'},
    {slug:first,summary:'第1号',publishedAt:'2026-12-05T12:21:40Z'}].map(r=>({
      ...r,title:'公開記事',environment:'環境',updatedAt:r.publishedAt,
    }));
  let active = true;
  t.mock.method(server,'createSupabaseServerClient',async()=>({rpc(name,args) {
    const info = rows.find(r=>r.slug===args.p_slug);
    const report = info && {...info, overview:article, highlights:'自動集計の補足',
      facts:{environment:'環境',start:'2026-11-26',end:'2026-12-05',tierStart:'2026-11-26',
        total:1287,tiers:[],encounters:[{name:'ランプドラゴン',rate:19.8}],wins:[{name:'テスト',rate:55}]}};
    return {abortSignal:async()=>({data:name!=='get_environment_reports'?[]:
      args.p_slug?(active?report:null):(active?rows:[])})};
  }}));
  const list = renderToStaticMarkup(ReportList({reports:await listReports()}));
  assert.equal(list.match(/<img /g)?.length,3);
  assert.doesNotMatch(list,/特別編|724戦/);
  assert.ok(list.includes('2026/12/13 20:16 JST'));
  for(const [id,day] of [[first,'05'],[slug,'12']]){
    const url = '/report-media/2026-12-'+day+'/cover.webp';
    assert.ok(fs.existsSync(path.join(__dirname,'../public',url)));
    const params=Promise.resolve({slug:id});
    const metadata=await generateMetadata({params});
    for(const card of [metadata.twitter, metadata.openGraph])assert.equal(card.images[0].url,url);
    const html=renderToStaticMarkup(await Page({params,searchParams:Promise.resolve({tab:'reports'})}));
    assert.ok(html.includes(url)&&list.includes(url));
    assert.match(html,/環境レポート一覧に戻る/);
    assert.ok(html.includes('href="/environment/reports"'));
    if (id===slug){
      assert.doesNotMatch(html+JSON.stringify(metadata),/724戦|勝率 TOP5|遭遇率 TOP5|評価確定時|集計期間|自動集計の補足|集計方法と注意事項/);
      assert.match(html,/Toli6LMpV08/);
    }else{
      for(const text of ['1,287戦','遭遇率 TOP5','勝率 TOP5','評価確定時のTier表','自動集計の補足'])assert.ok(html.includes(text),text);
    }
  }
  assert.deepEqual((await listWeeklyReports()).map(r=>r.slug),[first]);
  assert.deepEqual(await articleSources({blocks:[{type:'stats',kind:'wins',slug}]}),[]);
  active=false;
  await assert.rejects(generateMetadata({params:Promise.resolve({slug})}),/NEXT_HTTP_ERROR_FALLBACK;404/);
  assert.doesNotMatch(renderToStaticMarkup(ReportList({reports:await listReports()})),/2026-12-(05|12)\/cover/);
});
