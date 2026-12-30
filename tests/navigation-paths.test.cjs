/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { PublicHeader } = require("../src/components/environment/PublicHeader");
const { AppHeader } = require("../src/components/AppHeader");

const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));
const links = html => [...html.matchAll(/href="([^"]+)"/g)].map(match => match[1]);

test("public header exposes free sections and exactly one active section", () => {
  for (const current of ["/meta", "/matchups", "/reports", "/cards"]) {
    const html = render(PublicHeader, { member: false, current });
    for (const href of ["/guest", "/login", "/login?mode=signup", "/meta", "/matchups", "/reports", "/cards", "/?view=tier#public-tier-heading"]) {
      assert.ok(links(html).includes(href), href);
    }
    assert.deepEqual(links(html.match(/<a [^>]*aria-current="page"[^>]*>/g).join("")), [current]);
    assert.match(html, /環境相性表/);
    assert.match(html, /aria-label="カード検索"/);
  }
});

test("member can return from the free Tier table without sign-up messages", () => {
  const html = render(PublicHeader, { landing: true, member: true });
  assert.match(html, /会員ホームに戻る/);
  assert.ok(links(html).includes("#public-tier-heading"));
  assert.doesNotMatch(html, /登録|ログイン|\/login|\/guest/);
});

test("member and admin navigation keeps matchup views under analysis and environment", () => {
  for (const showAdmin of [false, true]) {
    for (const activeHref of ["/analysis", "/environment"]) {
      const html = render(AppHeader, { showAdmin, showEnvironment: true, activeHref });
      assert.equal(links(html).includes("/admin"), showAdmin);
      assert.deepEqual(links(html.match(/<a [^>]*aria-current="page"[^>]*>/g).join("")), [activeHref]);
      for (const name of ["戦績分析", "環境分析"]) assert.ok(html.includes(name));
      assert.doesNotMatch(html, /href="\/matrix|対面勝率表|環境相性表/);
    }
  }
});

test("the logo and sign-in screens use the same site name and current features", async () => {
  const login = require("../src/app/login/page").default;
  for (const mode of ["login", "signup", "reset"]) {
    const html = renderToStaticMarkup(await login({ searchParams: Promise.resolve({ mode }) }));
    assert.match(html, />SV Match Log<\/p>/);
    assert.match(html, /戦績管理・環境分析・最新Tier表/);
  }
  for (const html of [render(PublicHeader, { member: false }), render(AppHeader, { showAdmin: false, showEnvironment: true })]) {
    assert.match(html, /aria-label="SV Match Log"/);
    assert.match(html, />SV Match Log<\/span>/);
  }
});

test("only member home preloads match entry, including when the deck and guide links are visible", t => {
  const Link = require("next/link");
  const { LegalLinks, FirstUseTerms } = require("../src/components/LegalLinks");
  const { GameRightsNotice } = require("../src/components/GameRightsNotice");
  const requests = [];
  t.mock.method(Link, "render", ({ href, prefetch }) => {
    if (prefetch !== false) requests.push(href);
    return null;
  });
  for (const showAdmin of [false, true]) {
    for (const activeHref of ["/", "/matches", "/analysis", "/decks", "/environment", "/admin"]) {
      for (const navigationPrefetch of [true, false]) {
        render(AppHeader, { activeHref, showAdmin, showEnvironment: true, navigationPrefetch });
        assert.deepEqual(requests.splice(0), navigationPrefetch && activeHref === "/" ? ["/matches"] : []);
      }
    }
  }
  for (const component of [LegalLinks, FirstUseTerms, GameRightsNotice]) render(component, {});
  assert.deepEqual(requests, []);
});
