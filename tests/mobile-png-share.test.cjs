/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'),assert=require('node:assert/strict');
test('analysis keeps its section title and content without PNG sharing', () => {
 const React = require('react');
 const { renderToStaticMarkup } = require('react-dom/server');
 const { AnalysisBlock } = require('../src/components/analysis/AnalysisBlock');
 const html = renderToStaticMarkup(React.createElement(AnalysisBlock, { title: '使用デッキ別サマリー' }, '検証デッキ'));
 assert.match(html, /<section aria-labelledby="([^"]+)"[^>]*><h2 id="\1"[^>]*>使用デッキ別サマリー<\/h2>検証デッキ/);
 assert.doesNotMatch(html, /PNG|画像の保存|data-png|<button|download/);
});

test('report charts keep copy and Markdown controls without PNG export', () => {
 const React = require('react');
 const { renderToStaticMarkup } = require('react-dom/server');
 const { CopyButton, MarkdownDownloadButton } = require('../src/components/admin/WeeklyReportClientTools');
 const { WeeklyReportTables } = require('../src/components/admin/WeeklyReportViews');
 const html = renderToStaticMarkup(React.createElement(React.Fragment, null,
   React.createElement(WeeklyReportTables, { opponentRows: [], winRateRows: [], matchupRows: [], tierRows: [], correlationRows: [] }),
   React.createElement(CopyButton, { text: 'test', label: 'コピー' }),
   React.createElement(MarkdownDownloadButton, { markdown: 'test', fileName: 'report.md' })
 ));
 for (const title of ['ランクマで多く当たったデッキ','デッキ別の環境勝率','主要対面データ','Tier候補','環境相関図','コピー','Markdown保存']) {
   assert.ok(html.includes(title), title);
 }
 assert.doesNotMatch(html, /PNG|画像の保存|data-png/);
});
