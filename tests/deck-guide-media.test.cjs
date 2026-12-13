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

test('the guide interleaves each chart with its explanation and keeps the list collapsed', () => {
  const html = render(slug, article.replaceAll('\n', '\r\n'));
  let previous = -1;
  for (const marker of ['集計値', 'strength.webp', '「ほぼ無傷」の説明', 'rotation.webp',
    '具体例', '生成コスト', 'cost.webp', 'ランプの例', '結論文', 'recommendations.webp',
    '<details', '凡例', '【S】デッキ名', '</details>', '<iframe', '集計方法']) {
    const position = html.indexOf(marker);
    assert.ok(position > previous, marker);
    previous = position;
  }
  assert.doesNotMatch(html, /<details[^>]* open/);
});

test('an edited section structure defaults to the standard report without losing copy', () => {
  assert.equal(renderDeckGuide(slug, '新しい本文'), null);
  assert.equal(renderDeckGuide(slug, article.replace('【A】', '追加の解説')), null);
});
