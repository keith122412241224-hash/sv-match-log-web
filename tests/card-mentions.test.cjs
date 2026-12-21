/* eslint-disable @typescript-eslint/no-require-imports */
const test = require("node:test");
const assert = require("node:assert/strict");
const { createElement: h } = require("react");
const { renderToStaticMarkup: render } = require("react-dom/server");
const { cards, packs } = require("@/data/card-index.json");
const { splitCardNames } = require("@/lib/card-mentions");
const { CardText } = require("@/components/cards/CardText");
const { CardDetails } = require("@/app/cards/CardGallery");
const { EditorialBody } = require("@/components/environment/EditorialBody");
const { ReportArticle } = require("@/components/environment/ReportArticle");
const { renderDeckGuide } = require("@/app/reports/[slug]/DeckGuideMedia");
const { guideSlug } = require("@/lib/report-media");
const { default: comparison } = require("@/app/reports/2026-12-15-deck-comparison/page");
const mentions = t => splitCardNames(t).filter(p => typeof p !== "string");
const labels = html => [...html.matchAll(/aria-label="([^"]+)のカード詳細を開く"/g)].map(m => m[1]);
const show = ids => render(h(CardDetails, { ids, dismiss() {} }));

test("all catalog names, including tokens, are recognized in plain prose and retain every printing", () => {
  for (const card of cards) {
    const original = "採用は「" + card.name + "」です。\n『" + card.name + "』も。";
    if (card.name !== "過剰反応") assert.ok(mentions("採用は" + card.name + "です。")[0]?.ids.includes(card.id));
    const parts = splitCardNames(original);
    assert.equal(parts.map(x => typeof x === "string" ? x : x.label).join(""), original);
    const expected = cards.filter(c => c.name === card.name).map(c => c.id);
    assert.deepEqual(mentions(original).map(x => x.ids), [expected, expected], card.name);
  }
});

test("tournament names, shorthand, full titles and punctuation resolve without inner matches", () => {
  const text = "「劫焔のキマイラ」とキマイラ、伝心の相棒犬3枚。シトラスのフェアリー2体と相棒犬。";
  assert.deepEqual(mentions(text).map(x => x.ids), [[11034120], [11034120], [11013110], [10811120], [90011110], [11013110]]);
  assert.deepEqual(mentions("「ミルティオ」「アラ」「クキシロ」獣言探偵ノーシェとノーシェの尋問").map(x => x.ids),
    [[10554110], [10534120], [10564120], [11014110], [11013310]]);
  for (const bad of ["クキシロビショップ", "ナイトメア", "ミルティオナイトメア", "スペルキマイラ",
    "ドローに過剰反応してはいけない", "操り人形ネメシス", "異形エルフ", "ニーゲルヘリア神殺事件", "ミラー", "シャクドウナイトメア", "アラーム", "https://example.org/相棒犬?q=フェアリー"]) {
    assert.deepEqual(mentions(bad), [], bad);
  }
  assert.match(render(h(CardText, null, "<script>危険</script>")), /&lt;script&gt;/);
});

test("ambiguous characters and same-name reprints show the available cards without guessing", () => {
  for (const name of ["ララアンセム", "ストームブラスト"]) {
    const [{ ids }] = mentions(name);
    assert.equal(ids.length, 2);
    const html = show(ids);
    assert.match(html, /カードを選択/);
    assert.doesNotMatch(html, /aria-label="カード能力"/);
    for (const id of ids) {
      const card = cards.find(c => c.id === id);
      assert.ok(html.includes(card.name) && html.includes(packs[card.pack]));
      assert.ok(html.includes("/card-images/" + id + ".webp"));
    }
  }
});

test("weekly reports, article headings, captions and previews keep existing links and escapes intact", () => {
  const blocks = [{type:"heading",text:"相棒犬かシトラスか"}, {type:"text",text:"<em>伝心の相棒犬</em>"},
    {type:"image",id:"00000000-1234-5678-9012-345678901234",alt:"フェアリー2体"}];
  for (const preview of [false, true]) {
    const html = render(h(EditorialBody, {content:{blocks}, sources:[], preview}));
    assert.deepEqual(labels(html), ["相棒犬","シトラス","伝心の相棒犬","フェアリー"]);
    assert.match(html, /&lt;em&gt;/);
    assert.match(html, /alt="フェアリー2体"/);
    assert.doesNotMatch(html.match(/<a [^>]*>.*?<\/a>/s)[0], /<button/);
    assert.doesNotMatch(html, /<dialog|\/card-images\//);
  }
  const date = "2026-12-05T01:00:00Z";
  const weekly = render(h(ReportArticle, {copy:{overview:"大遊戯世界を採用", highlights:"知恵の輝き"},
    facts:{environment:"環境",start:date,end:date,tierStart:date,total:0,encounters:[{name:"フェアリー",rate:12}],wins:[],tiers:[]}}));
  assert.deepEqual(labels(weekly), ["大遊戯世界", "知恵の輝き"]);
});

test("both hand-written articles retain their card mentions including folded chapters", async () => {
  const guide = labels(render(renderDeckGuide(guideSlug, "")));
  assert.equal(guide.length, 20);
  assert.deepEqual(guide.filter(s => s === "ミロク"), ["ミロク", "ミロク"]);
  assert.deepEqual(labels(render(await comparison({searchParams:Promise.resolve({})}))), ["大遊戯世界", "知恵の輝き"]);
});

test("quoted ability targets include tokens but omit the card itself, keywords and crest names", () => {
  const html = show([11014110]);
  assert.match(html, /伝心の相棒犬のカード詳細を見る/);
  assert.match(html, /好奇のネズミのカード詳細を見る/);
  assert.doesNotMatch(html, /超進化時のカード詳細/);
  const card = { ...cards.find(c => c.id === 11014110), ability:"『獣言探偵・ノーシェ』『クレスト：綺羅星』『フェアリー』" };
  const body = render(h(CardDetails, {card, dismiss() {}}));
  assert.equal(body.match(/のカード詳細を見る/g)?.length, 1);
  assert.match(body, /フェアリーのカード詳細を見る/);
});
