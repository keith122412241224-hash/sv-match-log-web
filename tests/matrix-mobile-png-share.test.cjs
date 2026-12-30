/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'),assert=require('node:assert/strict');
test('matchup table keeps deck controls and match results without PNG sharing', () => {
 const React = require('react');
 const { renderToStaticMarkup } = require('react-dom/server');
 const { MatchupMatrix } = require('../src/components/MatchupMatrix');
 const { buildWinRateMatrixFromAggregates } = require('../src/lib/matchup-aggregates');
 const decks = ['a', 'b'].map(id => ({ id, name: id, class_name: 'エルフ' }));
 const groups = [{ myDeckId: 'a', opponentDeckId: 'b', total: 4, wins: 3 }];
 const rows = buildWinRateMatrixFromAggregates({ version: 1, totalMatches: 4, groups }, decks, decks);
 const html = renderToStaticMarkup(React.createElement(MatchupMatrix, { rows, opponentDecks: decks }));
 assert.match(html, /表示するデッキ/);
 assert.match(html, /75%/);
 assert.doesNotMatch(html, /PNG保存|相性表画像の保存|data-png|download/);
});
