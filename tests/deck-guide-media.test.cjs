/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { DeckGuideMedia } = require('../src/app/reports/[slug]/DeckGuideMedia');

const render = slug => renderToStaticMarkup(React.createElement(DeckGuideMedia, { slug }));

test('the deck guide links each original chart and embeds the specified YouTube video once', () => {
  const html = render('2026-12-12-d054cdc0-c782-4dd4-8359-ba4b1bfa5805');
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
