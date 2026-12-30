/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createElement } = require("react");
const { renderToStaticMarkup: render } = require("react-dom/server");
const { MatchupMatrix } = require("../src/components/MatchupMatrix");
const { buildWinRateMatrix } = require("../src/lib/analytics");

const decks = ["A", "B", "C", "D", "E", "F"].map(id => ({
  id, name: id === "A" ? "とても長いデッキ名".repeat(4) : id, class_name: "エルフ"
}));

// Ordered pairs are intentionally asymmetric. Each entry is [wins, games];
// an unplayed pair is different from a played pair with no wins.
const grid = [
  [[5,8], [2,4], [0,1], [9,20], [2,5], null],
  [[1,3], null, [3,5], [11,20], [8,20], [9,10]],
  [[10,10], [4,9], [1,2], null, [13,20], [7,20]],
  [[0,10], [1,1], [10,20], [6,10], null, [5,11]],
  [null, [7,11], [2,3], [5,10], [3,10], [1,8]],
  [[4,10], [8,19], null, [3,4], [0,9], [12,20]]
];
const matches = grid.flatMap((row, i) => row.flatMap((score, j) => !score ? [] :
  Array.from({ length: score[1] }, (_, k) => ({
    my_deck_id: decks[i].id, opponent_deck_id: decks[j].id, result: k < score[0] ? "win" : "lose"
  }))));
const rows = buildWinRateMatrix(matches, decks, decks);
const text = html => html.replace(/<[^>]*>/g, "");

function checkTable(html, mode) {
  const unit = mode === "combined" ? "件" : "戦";
  const header = html.match(/<thead\b[^>]*>(.*?)<\/thead>/s)[1];
  const headings = [...header.matchAll(/<th\b[^>]*>(.*?)<\/th>/gs)].map(m => text(m[1]));
  assert.deepEqual(headings, ["使用＼相手", ...decks.map(d => d.name)]);
  const body = html.match(/<tbody\b[^>]*>(.*?)<\/tbody>/s)[1];
  const renderedRows = [...body.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/gs)];
  assert.equal(renderedRows.length, decks.length);
  renderedRows.forEach((row, i) => {
    assert.equal(text(row[1].match(/<th\b[^>]*>(.*?)<\/th>/s)[1]), decks[i].name);
    const cells = [...row[1].matchAll(/<td\b[^>]*class="([^"]+)"[^>]*>(.*?)<\/td>/gs)];
    assert.equal(cells.length, decks.length);
    cells.forEach(([, style, content], j) => {
      const pair = decks[i].id + " vs " + decks[j].id;
      const [wins, total] = grid[i][j] ?? [0, 0];
      const values = [...content.matchAll(/<span\b[^>]*>(.*?)<\/span>/gs)].map(m => text(m[1]));
      assert.deepEqual(values, total ? [Math.round(1000 * wins / total) / 10 + "%", `${wins}勝 / ${total}${unit}`] : ["未対戦"], pair);
      // Use integer comparisons independent of the production band calculation.
      const color = !total || (mode && total < 10) ? "white"
        : 100 * wins >= 60 * total ? "emerald-700" : 100 * wins >= 50 * total ? "emerald-100"
        : 100 * wins >= 45 * total ? "slate-100" : 100 * wins >= 40 * total ? "amber-100" : "red-700";
      assert.deepEqual(style.split(" ").filter(c => c.startsWith("bg-")), ["bg-" + color], pair);
    });
  });
  assert.doesNotMatch(html, /指数|PNG|data-png-|download=|画像の保存/);
}

test("guest matrices show all 36 directional results, including small samples and unplayed cells", () => {
  assert.equal(rows[0].cells[0].winRate, 62.5);
  assert.equal(rows[0].cells[1].isLowSample, true);
  assert.ok(Number.isFinite(rows[0].cells[0].environmentIndex));
  for (const title of ["対面勝率表", "ゲスト対面勝率表"]) {
    const html = render(createElement(MatchupMatrix, {
      rows, opponentDecks: decks, title, environmentName: "検証環境", createdAtLabel: "2026/10/21"
    }));
    assert.ok(html.includes(">" + title + "</h2>"));
    assert.match(html, /検証環境 \/ 作成日 2026\/10\/21/);
    assert.match(html, />SV Match Log<\/div>/);
    assert.doesNotMatch(html, /参考値/);
    checkTable(html);
  }
});

test("personal matrices keep the same 36 results, use the selected count unit and mute samples below ten", () => {
  const original = structuredClone(rows);
  for (const analysisMode of ["direct", "combined"]) {
    const html = render(createElement(MatchupMatrix, { rows, opponentDecks: decks, analysisMode }));
    assert.ok(html.includes(analysisMode === "direct" ? "10戦未満は参考値" : "10件未満は参考値"));
    assert.doesNotMatch(html, /有利|不利|五分/);
    checkTable(html, analysisMode);
  }
  assert.deepEqual(rows, original);
});
