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

test("new article names open the published card, without redirecting older names", () => {
  const { catalog } = require("@/lib/card-catalog");
  for (const card of catalog.cards.filter(c => c.pack === 10011 || [90001120, 90001130, 90001140, 90064220].includes(c.id))) {
    const parts = mentions("使い方は「" + card.name + "」を参照。");
    assert.deepEqual(parts, [{ label: card.name, ids: [card.id] }]);
    const html = show(parts[0].ids);
    assert.ok(html.includes(card.name) && html.includes("/card-images/" + card.id + ".webp"));
  }
  assert.deepEqual(mentions("伝説の鳳凰・ほーちゃんと絢爛なる鳳凰・ほーちゃん").map(p => p.ids),
    [[11144110], [10244120]]);
  assert.deepEqual(mentions("ウィンターハート・オーキス＆ツヴァイとオーキス＆ツヴァイ").map(p => p.ids),
    [[11174110], [11174110]]);
  assert.deepEqual(mentions("聖冬の祈り・エイラとエイラの祈祷").map(p => p.ids), [[11164110], [90064220]]);
  for (const [name, oldId, newId] of [
    ["ほーちゃん", 10244120, 11144110], ["オーキス", 10174120, 11174110], ["ツヴァイ", 10274110, 11174110]
  ]) {
    const [{ ids }] = mentions(name);
    assert.ok(ids.includes(oldId) && ids.includes(newId));
    assert.match(show(ids), /カードを選択/);
  }
  assert.deepEqual(mentions("聖騎士の団員").map(p => p.ids), [[10361120]]);
});

test("the December report shows the seven announcements in both preview and reader views", () => {
  const { winterReport } = require("@/components/environment/WinterCardArt");
  const profiles = [
    [11174110, "ウィンターハート・オー\u2060キス＆ツ\u2060ヴァイ", "ネメシス／9コスト／5/5"],
    [11144110, "伝説の鳳凰・ほー\u2060ちゃん", "ドラゴン／7コスト／5/5"],
    [11134120, "極夜の軌跡・ドロシー", "ウィッチ／12コスト／6/6"],
    [11164110, "聖冬の祈り・エイラ", "ビショップ／5コスト／5/5"],
    [10361120, "聖騎士の団員", null],
    [11154110, "月夜の吸血姫・ヴァンピィ", "ナイトメア／5コスト／4/4"],
  ];
  const blocks = profiles.flatMap(([, name, stats]) => [
    {type:"heading", text:stats ? "新カード紹介" : name + "の能力変更｜回復の回数"},
    {type:"text", text: stats ? name + "（" + stats + "）\n\n使い方" : "第3弾の「" + name + "」です。"},
  ]);
  const content = { slug:winterReport, title:"新カード", cover:"00000000-1234-5678-9012-345678901230", blocks };
  const showArticle = (data, preview) => render(h(EditorialBody, { content:data, sources:[], preview }));
  for (const preview of [true,false]) {
    const html = showArticle(content, preview);
    const images = html.match(/<img[^>]*>/g);
    assert.equal(images.length, 8);
    assert.ok(images[0].includes('/api/report-images/' + content.cover + (preview ? '?preview=1' : '') + '"'));
    assert.equal((html.match(/使い方/g) ?? []).length, 5);
    assert.ok(!html.includes("\u2060"));
    assert.equal((html.match(/https:\/\/x\.com\/shadowverse_jp\/status\//g) ?? []).length, 7);
    const order = [11174110,11144110,11134120,11164110,90064220,10361120,11154110];
    const { catalog } = require("@/lib/card-catalog");
    order.forEach((id, i) => {
      const name = catalog.cards.find(c => c.id === id).name;
      const image = images[i+1];
      const src = "/report-media/2026-12-21/" + id + ".webp";
      assert.ok(image.includes('src="' + src + '"'));
      assert.ok(image.includes('alt="' + name) && image.includes('loading="lazy"'));
      assert.ok(labels(html).includes(name));
      const file = require("node:fs").readFileSync(require("node:path").join(__dirname,"../public",src));
      assert.equal(file.toString("ascii", 8, 12), "WEBP");
    });
  }
  assert.doesNotMatch(showArticle({...content, slug:"another-article"}, false), /report-media\/2026-12-21/);
  const manual = { type:"image", id:content.cover, alt:"手動の添付画像" };
  const one = showArticle({...content, blocks:[blocks[0],manual,blocks[1]]}, true);
  assert.doesNotMatch(one,/report-media\/2026-12-21/);
  assert.match(one,/手動の添付画像/);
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
