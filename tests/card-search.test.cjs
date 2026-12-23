/* eslint-disable @typescript-eslint/no-require-imports */
const test = require("node:test");
const assert = require("node:assert/strict");
const { createElement: h } = require("react");
const { renderToStaticMarkup: render } = require("react-dom/server");
const { cards, packs, asOf } = require("@/data/card-index.json");
const { catalog } = require("@/lib/card-catalog");
const { defaults, indexCards, searchCards, pageSize, leaders, kinds, rarities, officialCard } = require("@/lib/card-search");
const { CardSearch } = require("@/app/cards/CardSearch");
const { CardDetails, CardGallery } = require("@/app/cards/CardGallery");
const fs = require("node:fs");
const path = require("node:path");
const { metadata } = require("@/app/cards/page");
const { representativeDeck, deckPortrait } = require("@/lib/deck-portraits");
const index = indexCards(catalog.cards, catalog.packs);
const find = (filter = {}) => searchCards(index, { ...defaults, ...filter });

test("card snapshot has unique IDs, known labels and only the intended search fields", () => {
  assert.match(asOf, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Set(cards.map(c => c.id)).size, cards.length);
  for (const c of cards) {
    assert.deepEqual(Object.keys(c).sort(), [
      "id","name","reading","leader","cost","kind","rarity","pack","atk","life","rotation","token","tribes","keywords","starter","ability","evolvedAbility",
      ...(c.effects ? ["effects"] : [])
    ].sort());
    assert.ok(Number.isSafeInteger(c.id) && c.id > 0);
    assert.ok(c.name && c.reading && packs[c.pack] && kinds[c.kind] && leaders[c.leader] && rarities[c.rarity]);
    assert.equal(c.token, c.pack === 90000);
    for (const version of c.starter ? [c, c.starter] : [c]) {
      assert.equal(typeof version.ability, "string");
      assert.ok(version.evolvedAbility === null || typeof version.evolvedAbility === "string");
      assert.notEqual(version.evolvedAbility, version.ability);
      assert.doesNotMatch(version.ability + (version.evolvedAbility ?? ""), /[<>]/);
    }
    if (c.effects) {
      assert.ok(c.effects.length);
      assert.equal(new Set(c.effects.map(e => e.name)).size, c.effects.length);
      for (const effect of c.effects) {
        assert.deepEqual(Object.keys(effect).sort(), ["ability", "cost", "name"]);
        assert.ok(["クレスト", "結晶", "アクセラレート", "信仰"].includes(effect.name));
        assert.ok(c.keywords.includes(effect.name));
        assert.ok(Number.isInteger(effect.cost) && effect.cost >= 0);
        assert.ok(effect.ability.trim());
        assert.doesNotMatch(effect.ability, /[<>]/);
      }
    }
    assert.equal(new Set(c.keywords).size, c.keywords.length);
    assert.doesNotMatch([c.name, c.reading, ...c.tribes, ...c.keywords].join(" "), /[<>]/);
  }
  if (asOf === "2026-12-24") {
    assert.equal(cards.length, 1064);
    assert.equal(find().length, 965);
    assert.equal(find({ rotation: true }).length, 518);
    assert.equal(find({ query: "証拠" }).length, 12);
  }
});

test("kana width, reading, middle dots and multi-term AND search", () => {
  for (const query of ["のーしぇ", "ﾉｰｼｪ", "ノーシェ"]) {
    assert.deepEqual(find({ query, pack: "10010" }).map(c => c.id), [11014110, 11013310]);
  }
  assert.ok(find({ query: "じゅうげんたんていノーシェ" }).some(c => c.id === 11014110));
  assert.ok(find({ query: " 証拠　ロイヤル " }).some(c => c.id === 11024110));
  assert.ok(find({ query: "ドロー" }).some(c => c.keywords.includes("引く")));
  assert.ok(find({ query: "のーしぇ 疾走", kind: "2" }).some(c => c.id === 11013310));
  assert.deepEqual(find({ query: "のーしぇ", leader: "7", pack: "10010" }), []);
});

test("filters combine without losing neutral or zero, and 10 includes all higher costs", () => {
  assert.deepEqual(find({ query: "ノーシェ", leader: "1", cost: "6", kind: "1", pack: "10010", rarity: "4" })
    .map(c => c.id), [11014110]);
  for (const [options, cond] of [
    [{ cost: "0" }, c => c.cost === 0],
    [{ leader: "0" }, c => c.leader === 0],
    [{ cost: "10" }, c => c.cost >= 10],
    [{ tribe: "兵士" }, c => c.tribes.includes("兵士")],
    [{ rotation: true }, c => c.rotation]
  ]) {
    const found = find({ tokens: true, ...options });
    assert.ok(found.length);
    assert.equal(found.length, cards.filter(cond).length);
    assert.ok(found.every(cond));
  }
  assert.ok(find({ cost: "10", tokens: true }).some(c => c.cost > 10));
});

test("tokens are optional and separate printings keep their official IDs", () => {
  assert.ok(find().every(c => !c.token));
  assert.equal(find({ tokens: true }).length, cards.length);
  assert.ok(find({ query: "森の神秘", tokens: true }).some(c => c.id === 90011310));
  const copies = find({ query: "ストームブラスト" });
  for (const id of [10131320, 10831310]) assert.ok(copies.some(c => c.id === id));
  assert.ok(new Set(copies.map(c => c.pack)).size > 1);
  assert.equal(officialCard(11014110), "https://shadowverse-wb.com/ja/deck/cardslist/card/?card_id=11014110");
});

test("sorting preserves the search index and uses the actual cost", () => {
  const original = index.map(r => r.card.id);
  for (const [order, sign] of [["low", 1], ["high", -1]]) {
    const results = find({ order });
    assert.ok(results.every((c, i) => !i || sign * (c.cost - results[i - 1].cost) >= 0));
  }
  assert.deepEqual(index.map(r => r.card.id), original);
  assert.equal(find({order: "name"}).length, find().length);
});

test("only reviewed representative cards resolve to matching decks", () => {
  for (const c of cards) {
    const name = representativeDeck(c.id);
    if (c.id === 10903210) {
      assert.equal(c.leader, 0);
      assert.equal(name, "監獄ビショップ");
      assert.equal(deckPortrait(name, "ビショップ")?.card, c.id);
    } else if (name) assert.equal(deckPortrait(name, leaders[c.leader])?.card, c.id);
  }
  assert.equal(representativeDeck(11014110), "テンポエルフ");
  assert.equal(representativeDeck(-1), undefined);
});

test("public search initially renders 24 cards with only the first four images without remote requests", () => {
  assert.equal(metadata.alternates.canonical, "/cards");
  const html = render(h(CardSearch));
  assert.match(html, /role="search"/);
  assert.match(html, /aria-live="polite"/);
  assert.equal((html.match(/aria-haspopup="dialog"/g) ?? []).length, pageSize);
  assert.match(html, /次の24枚を表示/);
  assert.doesNotMatch(html, /<dialog|<iframe|<script|<img[^>]*src="https?:/);
  const images = html.match(/<img[^>]*>/g);
  assert.equal(images.length, 4);
  const firstPage = find().slice(0, pageSize);
  for (const [i, image] of images.entries()) {
    assert.ok(image.includes('src="' + "/card-images/" + firstPage[i].id + '.webp"'));
    assert.match(image, /loading="lazy"/);
    assert.match(image, /width="318" height="412"/);
  }
  assert.match(html, /© Cygames, Inc\./);
});

test("each print and token uses its own WebP, with no orphaned thumbnails", t => {
  const prepareCardImages = require("../scripts/prepare-card-images.cjs");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "card-gallery-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  prepareCardImages(dir);
  const filenames = fs.readdirSync(dir).filter(f => f.endsWith(".webp"));
  assert.deepEqual(filenames.sort(), cards.map(c => c.id + ".webp").sort());
  for (const name of filenames) {
    const buffer = fs.readFileSync(path.join(dir, name));
    assert.equal(buffer.toString("ascii", 0, 4), "RIFF", name);
    assert.equal(buffer.toString("ascii", 8, 12), "WEBP", name);
    assert.equal(buffer.readUInt32LE(4) + 8, buffer.length, name);
  }
  const reprints = render(h(CardGallery, { cards: find({ query: "ストームブラスト" }) }));
  for (const id of [10131320, 10831310]) {
    assert.ok(reprints.includes(packs[cards.find(c => c.id === id).pack]));
    assert.ok(reprints.includes("/card-images/" + id + ".webp"));
  }
});

test("card details identify the card, show relevant stats and link to its official page", () => {
  for (const id of [11014110, 11013310, 90011310, 10131320, 10831310]) {
    const card = cards.find(c => c.id === id);
    const html = render(h(CardDetails, { card, dismiss() {} }));
    assert.match(html, /<dialog aria-labelledby="card-title"/);
    assert.match(html, /aria-label="閉じる"/);
    assert.ok(html.includes(card.name));
    assert.ok(html.includes('/card-images/' + id + '.webp'));
    assert.ok(html.includes('href="' + officialCard(id) + '"'));
    assert.match(html, /target="_blank" rel="noopener noreferrer"/);
    assert.equal(html.includes("攻撃力 "), card.kind === 1);
    assert.equal(html.includes("体力 "), card.kind === 1);
    assert.equal(html.includes("ローテーション"), !card.token);
  }
});

const detailsOf = card => render(h(CardDetails, { card, dismiss() {} }));

test("Winterfest has 78 regular cards, four optional tokens and no duplicate previews", () => {
  const winter = find({ pack: "10011" });
  assert.equal(packs[10011], "トゥインクル・スノーフェスタ");
  assert.equal(winter.length, 78);
  assert.deepEqual(leaders.map((_, i) => winter.filter(c => c.leader === i).length), [8,10,10,10,10,10,10,10]);
  assert.deepEqual([1,2,3,4].map(r => winter.filter(c => c.rarity === r).length), [23,23,16,16]);
  assert.equal(winter.filter(c => c.effects?.some(e => e.name === "クレスト")).length, 9);
  assert.equal(winter.filter(c => c.effects?.some(e => e.name === "結晶")).length, 1);
  assert.equal(find({ pack: "10005", rotation: true }).length, 0);
  const tokens = [90001120, 90001130, 90001140, 90064220];
  assert.deepEqual(find({tokens:true}).filter(c => tokens.includes(c.id)).map(c => c.id).sort(), tokens);
  assert.ok(!find().some(c => tokens.includes(c.id)));
  for (const card of [...winter, ...cards.filter(c => tokens.includes(c.id))]) {
    const html = detailsOf(card);
    assert.ok(html.includes("/card-images/" + card.id + ".webp") && html.includes(officialCard(card.id)));
    assert.doesNotMatch(html, /先行公開|実装前|card-previews/);
  }
  if (asOf === "2026-12-24") {
    assert.deepEqual(find({ pack: "10011", rotation: true }), winter);
    assert.deepEqual(find().slice(0, 78), winter);
    const html = render(h(CardSearch));
    assert.match(html, /新弾の78枚を見る/);
    assert.doesNotMatch(html, /先行公開|実装予定|能力変更/);
  }
});

test("effect keywords, readings, token links and the new knight text survive the switch to Portal", () => {
  const ids = filters => find({pack: "10011", ...filters}).map(c => c.id);
  assert.deepEqual(ids({ query: "きょくや ドロー", cost: "10", leader: "3" }), [11134120]);
  assert.deepEqual(ids({ query: "クレスト 突進" }), [11154110]);
  assert.deepEqual(ids({ query: "疾走 守護", leader: "7" }), [11174110]);
  assert.deepEqual(ids({ query: "結晶 フィルレイン アクト" }), [11144120]);
  assert.deepEqual(find({ query: "エイラの祈祷" }), []);
  assert.deepEqual(find({ query: "えいらのきとう", kind: "3", tokens: true }).map(c => c.id), [90064220]);
  const html = id => detailsOf(cards.find(c => c.id === id));
  assert.match(html(11154110), /カウントダウン_3[\s\S]*バットのカード詳細を見る/);
  assert.match(html(11164110), /エイラの祈祷のカード詳細を見る/);
  assert.match(html(11174110), /ヴィクトリアのカード詳細を見る[\s\S]*疾走/);
  assert.match(html(11144120), /結晶　コスト 2[\s\S]*それに3ダメージ/);
  assert.match(html(10361120), /自分のターンごとに1回、自分のリーダーを1回復/);
  assert.doesNotMatch(html(10361120), /変更前の能力|変更後の能力|メンテナンス後/);
});

test("all supplementary effects are complete and visible, including older sets", () => {
  const effects = cards.flatMap(c => c.effects ?? []);
  if (asOf === "2026-12-24") {
    assert.deepEqual(["クレスト", "結晶", "アクセラレート", "信仰"].map(name =>
      effects.filter(e => e.name === name).length), [81, 6, 5, 6]);
  }
  for (const card of cards.filter(c => c.effects)) {
    const html = detailsOf(card);
    for (const effect of card.effects) {
      const body = html.split('<section aria-label="' + effect.name + '"')[1].split("</section>")[0];
      const text = body.replace(/<[^>]+>/g, "").replaceAll("&amp;", "&").replace(/\s/g, "");
      assert.ok(text.includes(effect.ability.replace(/\s/g, "")), card.name);
    }
  }
});

test("the full ability is present immediately in every card dialog, including tokens", () => {
  for (const c of cards) {
    const html = detailsOf(c);
    const section = html.split('<section aria-label="カード能力"')[1].split("</section>")[0];
    assert.doesNotMatch(section, /<details|<a |hidden|line-clamp/);
    for (const [, attrs] of section.matchAll(/<button ([^>]+)>/g)) {
      assert.match(attrs, /type="button" class="card-mention"/);
    }
    assert.doesNotMatch(html, /能力全文を公式で見る|能力文のキーワード/);
    const text = [...section.matchAll(/<p [^>]*whitespace-pre-wrap[^>]*>([\s\S]*?)<\/p>/g)]
      .map(m => m[1].replace(/<\/?(?:strong|span|button)\b[^>]*>/g, "")).join("\n\n");
    const expected = [c.ability, c.evolvedAbility].filter(Boolean).join("\n\n");
    assert.equal(text, render(h("span", null, expected)).slice(6, -7), c.id.toString());
    if (c.ability === "") assert.match(html, /能力なし/);
  }
});

test("all modes, evolution clauses, and starter differences survive the import", () => {
  if (asOf !== "2026-12-24") return;
  assert.equal(cards.filter(c => !c.ability).length, 10);
  assert.equal(cards.filter(c => c.starter).length, 5);
  assert.equal(cards.filter(c => c.starter && c.starter.ability !== c.ability).length, 2);
  assert.equal(cards.filter(c => c.evolvedAbility !== null).length, 0);
  const get = id => cards.find(c => c.id === id);
  assert.match(get(11014110).ability, /【ファンファーレ】.+\n\n【超進化時】/u);
  assert.match(get(10613310).ability, /\n（1）.+\n（2）/u);
  for (const c of cards.filter(c => c.starter)) {
    const html = detailsOf(c);
    const alt = html.split('<section aria-label="スターター版"')[1].split("</section>")[0];
    assert.ok(alt.includes("コスト " + c.starter.cost));
    if (c.starter.ability === c.ability) assert.match(alt, /能力文は通常版と同じ/);
    else assert.ok(alt.replace(/<[^>]+>/g, "").replace(/\s/g, "").includes(c.starter.ability.replace(/\s/g, "")));
  }
});

test("future distinct evolution text is shown verbatim as safe text", () => {
  const html = detailsOf({ ...cards[0], ability: "先頭\n選択肢", evolvedAbility: "変化後 <img onerror=bad>" });
  assert.match(html, /進化前[\s\S]*先頭\n選択肢[\s\S]*進化後[\s\S]*変化後 &lt;img onerror=bad&gt;/);
  assert.doesNotMatch(html, /<img onerror=/);
});
