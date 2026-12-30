/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { setup, matrixRedirect } = require('./server-page-fixture.cjs');
const { pages, state } = setup();
const { MatchupMatrix } = require('../src/components/MatchupMatrix');
const { buildWinRateMatrix } = require('../src/lib/analytics');

test('matrix bookmark destinations do not change at JST midnight or use a generated date', async t => {
  const start = Date.parse('2026-09-28T14:59:59.999Z');
  let now = start;
  t.mock.method(Date,'now',() => now);
  for (const scope of [undefined,'all','mine']) {
    const targets = [];
    for (now of [start,start + 1,Date.parse('2030-01-01T00:00:00Z')]) {
      const target = await matrixRedirect(pages.matrix,{scope,environment:'old',ranks:'a'});
      assert.equal(target.pathname + target.hash,scope === 'mine' ? '/analysis#personal-matrix' : '/environment#review-matrix');
      assert.deepEqual(Object.fromEntries(target.searchParams),{
        environment:'old',ranks:'a',...(scope === 'mine' ? {scope:'mine'} : {tab:'review'})
      });
      targets.push(target.href);
    }
    assert.equal(new Set(targets).size,1);
  }
  assert.deepEqual(state.calls,[]);
});

test('matrices with supplementary info hidden keep the same results across server and device clocks', t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-09-28T14:59:59.999Z')});
  const decks = state.decks;
  const rows = buildWinRateMatrix([{my_deck_id:'a',opponent_deck_id:'a',result:'win'}],decks,decks);
  for (const analysisMode of [undefined,'direct','combined']) {
    const element = createElement(MatchupMatrix,{rows,opponentDecks:decks,showSupplementaryInfo:false,
      environmentName:'テスト環境',populationLabel:'対象登録戦績',analysisMode});
    const renders = ['2026-09-28T14:59:59.999Z','2026-09-28T15:00:00Z','2030-01-01T00:00:00Z'].map(instant => {
      t.mock.timers.setTime(Date.parse(instant));
      return renderToStaticMarkup(element);
    });
    assert.equal(new Set(renders).size,1);
    assert.doesNotMatch(renders[0],/作成日|対象登録戦績|登録戦績ベース|テスト環境/);
    assert.match(renders[0],/>対面勝率表<\/h2>/);
    assert.ok(renders[0].includes(analysisMode === 'combined' ? '1勝 / 1件' : '1勝 / 1戦'));
  }
});
