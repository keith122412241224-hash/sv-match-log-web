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

test('matrix PNG scope: exact four product files; unchanged aggregation, auth, SQL, dependencies and inventory',()=>{
 const s=require('./matrix-mobile-png-share-scope.cjs'),cp=require('./historical-scope-process.cjs'),git=(...a)=>cp.execFileSync('git',a,{encoding:'utf8'}).replaceAll('\r\n','\n');
 assert.deepEqual(Object.keys(s.hashes).sort(),['src/components/MatchupMatrix.tsx','src/components/analysis/AnalysisPngPreview.tsx','src/components/PngSharePreview.tsx','src/lib/matrix-png.ts'].sort());Object.keys(s.hashes).forEach(s.assertReviewed);
 const files=git('ls-tree','-r','--name-only',s.base).trim().split('\n').filter(f=>/^(src|supabase)\//.test(f)||/^package(-lock)?\.json$/.test(f));
 for(const f of files)assert.equal(s.readBeforeMatrixPng(f),git('show',s.base+':'+f),f);
 assert.deepEqual(git('ls-files','--cached','--others','--exclude-standard','--','src','supabase').trim().split('\n').sort(),[...files.filter(f=>/^(src|supabase)\//.test(f)),...s.added].sort());
});
