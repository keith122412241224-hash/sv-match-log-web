/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { guideRecipeLists, guides, isHistoricalGuide } = require("@/data/deck-guides");
const { cards, asOf } = require("@/data/card-index.json");
const { guideNames, guideSlugs, guideHref } = require("@/lib/deck-guide-paths");
const { guideStats, guideReports, guideTier } = require("@/lib/deck-guide-data");
const { deckPortrait } = require("@/lib/deck-portraits");
const { leaders } = require("@/lib/card-search");
const { splitCardNames } = require("@/lib/card-mentions");

test("only exact named decks of the correct class lead to the 29 distinct guides", () => {
  assert.deepEqual(Object.keys(guides).sort(), [...guideNames].sort());
  assert.equal(new Set(Object.values(guideSlugs)).size, 29);
  for (const name of guideNames) {
    assert.match(guideHref({ name, className: deckPortrait(name).leader }), /^\/deck-guides\/[a-z-]+$/);
  }
  for (const name of ["constructor", "未分類", "実験体ウィッチ ", "融合AF", "兎ビショップ改"]) {
    assert.equal(guideHref({ name }), null);
  }
  assert.equal(guideHref({ name: "兎ビショップ", className: "エルフ" }), null);
});

test("reanimate keeps its own recipe and canonical name alongside aggro and midrange", () => {
  const name = "リアニメイトナイトメア";
  const guide = guides[name];
  assert.equal(guideHref({ name, className: "ナイトメア" }), "/deck-guides/reanimate-nightmare");
  assert.equal(guideHref({ name: "自傷ナイトメア" }), null);
  assert.match(guide.note, /自傷ナイトメア/);
  assert.equal(guide.checkedOn, "2026-12-28");
  assert.equal(new Map(guide.recipe).get(deckPortrait(name).card), 3);
  assert.equal(new Map(guide.recipe).get(11152310), 3);
  for (const other of ["アグロナイトメア", "ミッドレンジナイトメア"]) {
    assert.notEqual(guide.portal, guides[other].portal);
    assert.notEqual(guide.source, guides[other].source);
  }
});

test("N Puppet features the Alice list with its own sources, while Puppet AF keeps its original lists", () => {
  const guide = guides.N人形ネメシス;
  const { primary, comparison } = guideRecipeLists("N人形ネメシス");
  assert.equal(primary, guide.variant);
  assert.equal(primary.author, "RIDDLE 折り紙");
  assert.equal(new Map(primary.recipe).get(11104110), 3);
  assert.equal(primary.recipe.reduce((n, [id, count]) =>
    n + (cards.find(card => card.id === id).leader === 0 ? count : 0), 0), 15);
  assert.equal(comparison, guide);
  assert.equal(comparison.author, "まーにゃ・うらら姫");
  assert.match(guide.note, /まーにゃ・うらら姫/);
  assert.notEqual(primary.portal, comparison.portal);
  assert.notEqual(primary.source, comparison.source);
  const af = guideRecipeLists("人形AFネメシス");
  assert.equal(af.primary, guides.人形AFネメシス);
  assert.equal(af.comparison, guides.人形AFネメシス.variant);
  assert.equal(new Map(af.primary.recipe).get(10774120), 3);
});

test("rotation changes flag old recipes without relabeling eligible decks or replacing editorial notes", () => {
  const historical = guideNames.filter(name => isHistoricalGuide(guides[name]));
  for (const name of guideNames) {
    const guide = guides[name];
    const legal = guide.recipe.every(([id]) => cards.some(c => c.id === id && c.rotation));
    assert.equal(historical.includes(name), guide.historical || !legal, name);
  }
  if (asOf === "2026-12-24") {
    assert.deepEqual(historical.sort(), ["魔手ウィッチ","シャクドウナイトメア","ミルティオナイトメア","クキシロビショップ"].sort());
    assert.equal(guideNames.filter(n => guides[n].variant).length, 18);
    for (const name of ["ほーちゃんドラゴン", "監獄ビショップ", "N人形ネメシス", "エイラビショップ"]) {
      assert.ok(guideHref({ name }) && !isHistoricalGuide(guides[name]));
    }
    assert.ok(!historical.includes("兎ビショップ"));
    assert.match(guides.実験体ウィッチ.note, /セフィーウィッチ/);
  }
});

for (const [name, guide] of Object.entries(guides)) {
  if (guide.variant) {
    test(name + " has a separate legal 40-card X list and matching Portal link", () => {
      const { variant } = guide;
      assert.match(variant.source, /^https:\/\/x\.com\/\w+\/status\/\d+$/);
      assert.ok(variant.author && !isHistoricalGuide(guide));
      const portal = new URL(variant.portal);
      assert.equal(portal.origin + portal.pathname, "https://shadowverse-wb.com/ja/deck/detail/");
      const [v, cls, ...encoded] = portal.searchParams.get("hash").split(".");
      assert.equal(v, "1");
      assert.equal(leaders[Number(cls)], deckPortrait(name).leader);
      assert.equal(encoded.length, 40);
      const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
      const expected = encoded.map(t => [...t].reduce((n, c) => n * 64 + alphabet.indexOf(c), 0));
      const expand = list => list.flatMap(([id, count]) => Array(count).fill(id)).sort();
      assert.deepEqual(expand(variant.recipe), expected.sort());
      assert.notDeepEqual(expand(guide.recipe), expand(variant.recipe));
      const byName = list => list.map(([id, copies]) => [cards.find(c => c.id === id).name, copies]).sort();
      assert.notDeepEqual(byName(guide.recipe), byName(variant.recipe));
      const names = new Set();
      for (const [id, count] of variant.recipe) {
        const c = cards.find(card => card.id === id);
        assert.ok(c && !c.token && c.rotation && (!c.leader || c.leader === Number(cls)));
        assert.ok(count >= 1 && count <= 3 && !names.has(c.name));
        names.add(c.name);
      }
    });
  }
  test(name + " has exactly the 40 cards listed on Deck Portal and a playable opening", () => {
    const leader = deckPortrait(name).leader;
    const portal = new URL(guide.portal);
    assert.equal(portal.origin + portal.pathname, "https://shadowverse-wb.com/ja/deck/detail/");
    const [version, cls, ...encoded] = portal.searchParams.get("hash").split(".");
    assert.equal(version, "1");
    assert.equal(leaders[Number(cls)], leader);
    assert.equal(encoded.length, 40);
    const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
    const expected = encoded.map(token => [...token].reduce((n, char) => n * 64 + alphabet.indexOf(char), 0));
    const list = guide.recipe.flatMap(([id, copies]) => Array(copies).fill(id));
    assert.deepEqual(list.sort(), expected.sort());
    assert.equal(new Set(list).size, guide.recipe.length);
    const names = new Set();
    for (const [id, copies] of guide.recipe) {
      const c = cards.find(c => c.id === id);
      assert.ok(c && !c.token && (c.leader === 0 || leaders[c.leader] === leader));
      assert.ok(copies >= 1 && copies <= 3 && !names.has(c.name));
      names.add(c.name);
      assert.ok(isHistoricalGuide(guide) || c.rotation, c.name);
    }
    if (guide.historical) assert.match(guide.note, /対象外/);
    assert.ok(guide.mulligan.length >= 2 && guide.refs.length && guide.summary.length >= 30);
    for (const [id, reason] of guide.mulligan) assert.ok(list.includes(id) && reason.length >= 16);
    assert.equal(guide.turns.length, 3);
    assert.ok(guide.counters.length >= 2);
    for (const url of [guide.source, guide.image, ...guide.refs.map(r => r[1])]) assert.equal(new URL(url).protocol, "https:");
    for (const text of [guide.summary, ...guide.turns, ...guide.counters]) {
      assert.ok(text.length >= 25);
      assert.equal(splitCardNames(text).map(v => typeof v === "string" ? v : v.label).join(""), text);
    }
  });
}

const name = "兎ビショップ";
const decks = ["実験体ウィッチ", name, "コンボエルフ", "ランプドラゴン", "海賊ロイヤル"].map((n, deckId) =>
  ({ deckId, name: n, className: deckPortrait(n).leader, tier: 1 }));
const release = { environmentName: "テスト", publishedAt: "pub", periodStart: "start", periodEnd: "end", decks };
const matrix = { ...release, ratings: [[null, 2, 0, 1, null], [-2, null, 0, 1, null]] };
const meta = { environmentName: "テスト", snapshot: { periodStart: "short", periodEnd: "latest",
  totalMatches: 100, wins: [{ name, rate: 0 }], encounters: [{ name: "別デッキ", rate: 25 }] } };

test("rankings have their own period, true zero survives, mirror and unpublished pairs stay hidden", () => {
  const { tier, rows, publication, ranking } = guideStats(name, release, meta, matrix);
  assert.equal(tier, 1);
  assert.equal(ranking.from, "short");
  assert.equal(publication.from, "start");
  assert.deepEqual(ranking.win, { rank: 1, rate: 0 });
  assert.equal(ranking.encounter, null);
  assert.deepEqual(rows.map(r => [r.deck.name, r.rating]), [["ランプドラゴン", 1], ["コンボエルフ", 0], ["実験体ウィッチ", -2]]);
});

test("no joins across publication changes, old environments or ambiguous deck names", () => {
  for (const k of ["environmentName", "publishedAt", "periodStart", "periodEnd"]) {
    assert.deepEqual(guideStats(name, release, meta, { ...matrix, [k]: "changed" }).rows, []);
  }
  const changed = guideStats(name, release, { ...meta, environmentName: "新環境" }, matrix);
  assert.equal(changed.tier, null);
  assert.deepEqual(changed.rows, []);
  assert.equal(guideTier(name, { ...release, decks: [...decks, decks[1]] }), null);
  assert.equal(guideTier(name, { ...release, decks: [{ name, className: "エルフ", tier: 1 }] }), null);
  assert.deepEqual(guideStats(name, release, meta, { ...matrix, decks: [...decks, decks[1]] }).rows, []);
  assert.equal(guideStats(name, null, null, null).ranking, null);
  assert.deepEqual(guideStats(name, null, meta, matrix).rows, []);
  const report = { title: name, summary: "", environment: "テスト" };
  assert.deepEqual(guideReports(name, [report, { ...report, environment: "旧" }, { ...report, title: "他" }], "テスト"), [report]);
});
