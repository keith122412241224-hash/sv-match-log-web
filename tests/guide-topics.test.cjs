/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { renderToStaticMarkup } = require("react-dom/server");
const data = require("../src/lib/data");
const { default: GuidePage, metadata } = require("../src/app/guide/page");
const { groups } = require("../src/app/guide/topics");

test("guide topics have unique anchors and link only to current screenshots", async t => {
  t.mock.method(data, "getCurrentUser", async () => null);
  const html = renderToStaticMarkup(await GuidePage());
  const topics = groups.flatMap(group => group.topics);
  assert.equal(new Set(topics.map(topic => topic.id)).size, topics.length);
  for (const anchor of ["start", "input", "decks", "analysis", "matchups", "matrix", "environment", "environment-review", "reports"]) {
    assert.ok(topics.some(topic => topic.id === anchor), anchor);
  }
  assert.doesNotMatch(metadata.description + html, /PNG保存|画像に保存|「実測勝率」を選/);
  assert.doesNotMatch(html, /\/guide\/(analysis|matchups|matrix)\.webp/);
  assert.deepEqual(topics.filter(topic => !topic.image).map(topic => topic.id), ["analysis", "matchups", "matrix"]);
  for (const { id, image } of topics) {
    assert.ok(html.includes(`href="#${id}"`) && html.includes(`id="${id}"`), id);
    if (!image) continue;
    const [file, width, height, alt] = image;
    const src = "/guide/" + file + ".webp";
    assert.ok(html.includes(`src="${src}"`) && html.includes(`href="${src}"`), src);
    assert.ok(alt && width > 0 && height > 0);
    assert.ok(fs.statSync(path.join(__dirname, "../public", src)).size > 0);
  }
});

test("guide links point to public destinations or the matching member screens", async t => {
  for (const user of [null, { is_anonymous: true }, { is_anonymous: false }]) {
    const mock = t.mock.method(data, "getCurrentUser", async () => user);
    const html = renderToStaticMarkup(await GuidePage());
    mock.mock.restore();
    const links = [...html.matchAll(/href="([^"]+)"/g)].map(match => match[1]);
    for (const href of ["/?view=tier#public-tier-heading", "/matchups", "/meta", "/cards"]) assert.ok(links.includes(href), href);
    const member = user?.is_anonymous === false;
    assert.ok(links.includes(member ? "/environment/reports" : "/reports"));
    assert.ok(!links.some(href => href.startsWith("/matrix")));
    for (const tab of ["input", "analysis", "matrix"]) {
      const article = html.split('id="' + tab + '"')[1].split("</article>")[0];
      assert.equal(article.includes('href="/guest?tab=' + tab + '"'), !member, tab);
    }
    assert.equal(links.includes("/guest"), !member);
    for (const href of ["/analysis", "/matches", "/analysis?scope=mine#personal-matrix", "/environment?tab=review", "/environment", "/decks", "/environment/reports"]) {
      assert.equal(links.includes(href), member, href);
    }
  }
});

test("guide distinguishes personal, guest and environment matchup views", () => {
  const topics = groups.flatMap(group => group.topics);
  const personal = topics.find(topic => topic.id === "matrix");
  const review = topics.find(topic => topic.id === "environment-review");
  assert.equal(personal.memberLink[0], "/analysis?scope=mine#personal-matrix");
  assert.equal(personal.publicLink[0], "/guest?tab=matrix");
  assert.match(personal.body.join(""), /戦績分析.*デッキ別対面分析.*対面勝率表/);
  assert.equal(review.memberLink[0], "/environment?tab=review");
  assert.match(review.body.join(""), /総合対面相性表.*主要8デッキ.*全デッキ.*マスを押すと.*判定.*理由.*評価時の実測勝率.*対戦数/);
});
