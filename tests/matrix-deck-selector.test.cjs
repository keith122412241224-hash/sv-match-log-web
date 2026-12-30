/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup: render } = require("react-dom/server");
const { MatchupMatrix } = require("../src/components/MatchupMatrix");
const { buildWinRateMatrix } = require("../src/lib/analytics");

const decks = [
  { id: "witch2", name: "ウィッチ後発", class_name: "ウィッチ" },
  { id: "elf", name: "長い名前".repeat(30), class_name: "エルフ" },
  { id: "witch1", name: "ウィッチ先発", class_name: "ウィッチ" },
  { id: "unknown", name: "新クラスのデッキ", class_name: "未定義クラス" },
  { id: "blank", name: "クラス未設定", class_name: "" },
  { id: "royal", name: "ロイヤルデッキ", class_name: "ロイヤル" }
];
const matches = Array.from({ length: 8 }, (_, i) => ({
  my_deck_id: "witch2", opponent_deck_id: "elf", result: i < 5 ? "win" : "lose"
}));
const props = { rows: buildWinRateMatrix(matches, decks, decks), opponentDecks: decks, createdAtLabel: "2026/10/21" };
const all = decks.map(d => d.id);
const text = html => html.replace(/<[^>]*>/g, "");
const buttons = html => [...html.matchAll(/<button\b[^>]*aria-pressed="(true|false)"[^>]*>(.*?)<\/button>/gs)]
  .map(([, selected, content]) => ({ name: text(content), pressed: selected === "true" }));

function checkSelection(html, ids) {
  const visible = decks.filter(deck => ids.includes(deck.id));
  assert.ok(html.includes(`${visible.length} / 6デッキを表示中`));
  assert.deepEqual(buttons(html), [1,5,0,2,3,4].map(i => ({
    name: decks[i].name, pressed: ids.includes(decks[i].id)
  })));
  assert.doesNotMatch(html, /PNG|data-png-|画像の保存|download=/);
  if (!visible.length) {
    assert.doesNotMatch(html, /<table\b|<td\b/);
    assert.match(html, /表示するデッキが選択されていません。/);
    return;
  }
  const headings = [...html.matchAll(/<th\b[^>]*>(.*?)<\/th>/gs)].map(m => text(m[1]));
  const names = visible.map(d => d.name);
  assert.deepEqual(headings, ["使用＼相手", ...names, ...names]);
  const cells = [...html.matchAll(/<td\b[^>]*>(.*?)<\/td>/gs)].map(m => text(m[1]));
  assert.deepEqual(cells, visible.flatMap(my => visible.map(other =>
    my.id === "witch2" && other.id === "elf" ? "62.5%5勝 / 8戦" : "未対戦"
  )));
}

test("selectors start closed and grouped by class; both axes retain the original catalog order", () => {
  for (const title of ["対面勝率表", "ゲスト対面勝率表"]) {
    const html = render(React.createElement(MatchupMatrix, { ...props, title }));
    checkSelection(html, all);
    assert.match(html, /aria-label="表示するデッキ"/);
    const groups = [...html.matchAll(/<section aria-label="([^"]+)のデッキ"/g)].map(m => m[1]);
    assert.deepEqual(groups, ["エルフ", "ロイヤル", "ウィッチ", "その他"]);
    for (const [name, total] of [["エルフ",1], ["ロイヤル",1], ["ウィッチ",2], ["その他",2]]) {
      assert.ok(text(html).includes(`${name}（${total} / ${total}）`));
      assert.ok(html.includes(`aria-label="${name}を全解除"`));
    }
    const controls = [...html.matchAll(/aria-controls="([^"]+)"/g)].map(m => m[1]);
    const ids = [...html.matchAll(/<div\b[^>]*hidden=""[^>]*id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(controls).size, 5);
    assert.deepEqual(controls, ids);
    assert.equal((html.match(/aria-expanded="false"/g) ?? []).length, 5);
    assert.doesNotMatch(html, /aria-expanded="true"/);
  }
});

// Trigger the component's actual handlers. React's server renderer re-renders
// the same component after each synchronous state update, retaining its hooks.
function replay(labels) {
  function content(node) {
    if (Array.isArray(node)) return node.map(content).join("");
    if (React.isValidElement(node)) return content(node.props.children);
    return String(node ?? "");
  }
  function findButton(node, label) {
    if (Array.isArray(node)) return node.map(child => findButton(child, label)).find(Boolean);
    if (!React.isValidElement(node)) return;
    const p = node.props;
    if (p.onClick && (p["aria-label"] ?? content(p.children)).startsWith(label)) return p;
    return findButton(p.children, label);
  }
  let index = 0;
  function Selector() {
    const tree = MatchupMatrix(props);
    if (index < labels.length) {
      const label = labels[index++];
      const button = findButton(tree, label);
      assert.ok(button && !button.disabled, label);
      button.onClick();
    }
    return tree;
  }
  const html = render(React.createElement(Selector));
  assert.equal(index, labels.length);
  return html;
}

test("individual, class and bulk choices update both axes, counts, pressed states and the empty message", () => {
  const steps = ["表示するデッキ", "ウィッチ（"];
  const opened = replay(steps);
  assert.equal((opened.match(/aria-expanded="true"/g) ?? []).length, 2);
  checkSelection(opened, all);
  steps.push("ウィッチ後発");
  const partial = replay(steps);
  checkSelection(partial, all.filter(id => id !== "witch2"));
  assert.ok(text(partial).includes("ウィッチ（1 / 2）"));
  assert.match(partial, /aria-label="ウィッチを全選択"/);
  steps.push("ウィッチを全選択");
  checkSelection(replay(steps), all);
  steps.push("ウィッチを全解除");
  checkSelection(replay(steps), ["elf", "unknown", "blank", "royal"]);
  steps.push("全非表示");
  checkSelection(replay(steps), []);
  steps.push("ウィッチ後発", "エルフを全選択");
  checkSelection(replay(steps), ["witch2", "elf"]);
  steps.push("全表示", "表示するデッキ");
  const closed = replay(steps);
  checkSelection(closed, all);
  assert.match(closed, /<button\b[^>]*aria-expanded="false"[^>]*>.*?表示するデッキ/s);
});

test("an empty catalog has no deck choices, class headings, results or export control", () => {
  const html = render(React.createElement(MatchupMatrix, { rows: [], opponentDecks: [] }));
  assert.match(html, /0 \/ 0デッキを表示中/);
  assert.match(html, /表示するデッキが選択されていません。/);
  assert.doesNotMatch(html, /のデッキ"|aria-pressed=|<table\b|PNG|download=/);
});
