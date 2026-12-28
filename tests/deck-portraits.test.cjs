/* eslint-disable @typescript-eslint/no-require-imports */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createElement: h } = require("react");
const { renderToStaticMarkup: render } = require("react-dom/server");
const { deckPortrait, representativeDeck } = require("@/lib/deck-portraits");
const { ClassIcon, DeckIcon, DeckWithClassIcon, DeckLabel } = require("@/components/ClassIcon");
const { PublishedTierList } = require("@/components/environment/PublishedTierList");
const { ReviewMatrixTable } = require("@/components/environment-review/ReviewMatrixTable");

const winterPortraits = [
  ["リアニメイトナイトメア", "ナイトメア", 11151110],
  ["ほーちゃんドラゴン", "ドラゴン", 11144110],
  ["監獄ビショップ", "ビショップ", 10903210],
  ["エイラビショップ", "ビショップ", 11164110],
  ["人形ネメシス", "ネメシス", 11174110],
];

const catalog = [
  "コンボエルフ", "テンポエルフ", "証拠ロイヤル", "海賊ロイヤル",
  "連携ロイヤル", "エンハンスロイヤル", "実験体ウィッチ", "秘術ウィッチ",
  "スペルウィッチ", "魔手ウィッチ", "ランプドラゴン", "フェイスドラゴン",
  "ミッドレンジナイトメア", "アグロナイトメア", "シャクドウナイトメア", "ミルティオナイトメア",
  "兎ビショップ", "クキシロビショップ", "アミュレットビショップ", "消滅ビショップ",
  "融合ネメシス", "融合AFネメシス", "アーティファクトネメシス", "ハイランダーネメシス",
  ...winterPortraits.map(([name]) => name),
];

test("published archetypes have distinct local WebP files and matching class", () => {
  const ids = new Set();
  for (const name of catalog) {
    const { leader, card } = deckPortrait(name);
    assert.ok(name.endsWith(leader));
    assert.equal(deckPortrait(name, leader).card, card);
    assert.equal(representativeDeck(card), name);
    assert.ok(Number.isSafeInteger(card));
    ids.add(card);
    const data = fs.readFileSync(path.join(__dirname, "../public/deck-icons", card + ".webp"));
    assert.equal(data.toString("ascii", 8, 12), "WEBP");
    assert.ok(data.length < 16384);
  }
  assert.equal(ids.size, catalog.length);
});

test("winter decks use the selected card and the deck's class, including neutral Azvaldt", () => {
  for (const [name, leader, card] of winterPortraits) {
    assert.deepEqual(deckPortrait(name), { leader, card });
    assert.equal(deckPortrait(name + "改"), null);
    assert.equal(deckPortrait(name, "エルフ"), null);
    const url = "/deck-icons/" + card + ".webp";
    assert.ok(render(h(DeckIcon, { name })).includes(url));
    assert.ok(render(h(DeckWithClassIcon, { name, className: leader })).includes(url));
    assert.doesNotMatch(render(h(DeckIcon, { name, className: "エルフ" })), /deck-icons/);
  }
});

test("do not guess deck from partial matches, arbitrary names or conflicting classes", () => {
  for (const name of ["未分類", "コンボエルフ改", "エルフ", "../../deck", "constructor", "__proto__"]) {
    assert.equal(deckPortrait(name), null);
  }
  assert.equal(deckPortrait("コンボエルフ", "ウィッチ"), null);
  assert.match(render(h(DeckIcon, { name: "新デッキ", className: "エルフ" })), /classicon/);
  assert.equal(render(h(DeckIcon, { name: "新デッキ" })), "");
  assert.doesNotMatch(render(h(ClassIcon, { className: "エルフ" })), /deck-icons/);
});

test("one portrait per deck everywhere, including both matrix axes", () => {
  const decks = catalog.slice(0, 2).map((name, deckId) => ({name, className: "エルフ", deckId, tier: 1}));
  const tiers = render(h(PublishedTierList, { decks }));
  const matrix = render(h(ReviewMatrixTable, { visible: decks, label: d => d.name, cell: () => "△" }));
  for (const deck of decks) {
    const url = "/deck-icons/" + deckPortrait(deck.name).card + ".webp";
    assert.equal(tiers.split(url).length - 1, 1);
    assert.equal(matrix.split(url).length - 1, 2);
    assert.ok(render(h(DeckWithClassIcon, deck)).includes(url));
    assert.ok(matrix.includes('aria-label="' + deck.name + '"'));
  }
  assert.equal(matrix.match(/ミラー・評価対象外/g).length, 4);
});

test("preserve short labels and provide a preferred wrap point without changing text", () => {
  assert.match(render(h(DeckLabel, {name: "ミッドレンジナイトメア", className: "ナイトメア"})), /ミッドレンジ<wbr\s*\/>ナイトメア/);
  assert.doesNotMatch(render(h(DeckLabel, {name: "ミッドメア", className: "ナイトメア"})), /wbr/);
});

test("environment rankings use portraits and class filters keep their emblems", () => {
  const { EnvironmentData } = require("@/components/environment/EnvironmentData");
  const { RANK_ATOMS } = require("@/lib/rank-selection");
  const end = "2026-12-17T00:00:00Z";
  const total = { status: "available", totalMatches: 100 };
  const current = {
    encounter: { status: "available", count: 25 },
    winrate: { status: "available", targetRegistrations: 20, evaluationCount: 20, wins: 12 }
  };
  const row = { key: "a", name: "実験体ウィッチ", className: "ウィッチ", current, previous: null };
  const data = { period: "all", comparison: "not_applicable", rankFilters: RANK_ATOMS, dataThrough: end,
    current: { start: null, end, total }, previous: null, decks: [row] };
  const html = render(h(EnvironmentData, { data, activeDeckIds: ["a"] }));
  assert.match(html, /25\.0%/);
  assert.match(html, /60\.0%/);
  assert.equal(html.split("/deck-icons/10934110.webp").length - 1, 4);
  const filters = html.match(/<fieldset[^>]*>[\s\S]*?<\/fieldset>/)[0];
  assert.match(filters, /classicon/);
  assert.doesNotMatch(filters, /deck-icons/);
});
