import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CardMention } from "@/components/cards/CardMention";
import { CardText } from "@/components/cards/CardText";
import { DeckIcon, DeckLabel } from "@/components/ClassIcon";
import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { currentTiers } from "@/components/environment/PublicTierCard";
import { judgmentByRating } from "@/components/environment-review/ReviewMatrixTable";
import catalog from "@/data/card-index.json";
import { catalogById, checkedOn, guides, isHistoricalGuide, isRotationList, type DeckGuide } from "@/data/deck-guides";
import { guideReports, guideStats } from "@/lib/deck-guide-data";
import { guideNames, guideHref, guideSlugs, type GuideName } from "@/lib/deck-guide-paths";
import { formatEnvironmentPercent } from "@/lib/environment-dashboard";
import { getPublicMatchups } from "@/lib/public-matchups";
import { getPublicMeta } from "@/lib/public-meta";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { listReports } from "@/lib/public-reports";
import { formatJstDateTime } from "@/lib/utils";
import "../guides.css";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
const phases = ["序盤", "中盤", "終盤"];

function resolveName(slug: string) {
  return guideNames.find(name => guideSlugs[name] === slug) ?? notFound();
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const name = resolveName(slug);
  const guide = guides[name];
  const title = name + (isHistoricalGuide(guide) ? "の旧構築" : "のデッキレシピ") + "とマリガン・立ち回り・対策｜SV Match Log";
  return publicPageMetadata("/deck-guides/" + slug, title, guide.summary);
}

function Source({ url, children }: { url: string; children: ReactNode }) {
  return <a href={url} target="_blank" rel="noopener noreferrer">{children}<span aria-hidden="true"> ↗</span></a>;
}

function CardList({ recipe, prefix }: { recipe: DeckGuide["recipe"]; prefix: string }) {
  const cards = recipe.map(([id, copies]) => ({ card: catalogById.get(id)!, copies }))
    .sort((a, b) => a.card.cost - b.card.cost);
  return (
    <fieldset className="dg-view">
      <legend className="sr-only">レシピの表示形式</legend>
      <input type="radio" defaultChecked name={prefix + "-format"} id={prefix + "-tiles"} /><label htmlFor={prefix + "-tiles"}>画像</label>
      <input type="radio" className="dg-as-list" name={prefix + "-format"} id={prefix + "-list"} /><label htmlFor={prefix + "-list"}>カード名・枚数</label>
      <span className="dg-sub">カードを選ぶと能力を表示</span>
      <ul aria-label="カードと採用枚数">
        {cards.map(({ card, copies }) => <li key={card.id}>
          <CardMention label={card.name + " " + copies + "枚"} ids={[card.id]}>
            <Image src={"/card-images/" + card.id + ".webp"} width={318} height={412} alt="" unoptimized />
            <span className="dg-cost">{card.cost}</span>
            <span className="dg-cardname">{card.name}</span>
            <b>×{copies}</b>
          </CardMention>
        </li>)}
      </ul>
    </fieldset>
  );
}

function Changes({ base, next }: { base: DeckGuide["recipe"]; next: DeckGuide["recipe"] }) {
  const counts = (list: DeckGuide["recipe"]) => new Map(list.map(([id, n]) => [catalogById.get(id)!.name, n]));
  const before = counts(base);
  const after = counts(next);
  const names = Array.from(new Set([...Array.from(before.keys()), ...Array.from(after.keys())]));
  return <ul className="dg-diff" aria-label="基本構築からの変更枚数">
    {names.map(name => {
      const a = before.get(name) ?? 0;
      const b = after.get(name) ?? 0;
      return a === b ? null : <li key={name}><CardText>{name}</CardText><b>{a} → {b}枚</b></li>;
    })}
  </ul>;
}

function Recipe({ name }: { name: GuideName }) {
  const guide = guides[name];
  const { recipe, variant } = guide;
  const outside = recipe.map(([id]) => catalogById.get(id)!).filter(card => !card.rotation);
  const total = recipe.reduce((sum, [, copies]) => sum + copies, 0);
  const source = guide.author ? guide.author + "さんの投稿（X）" : new URL(guide.source).hostname === "gamewith.jp" ? "GameWith" : "BEYOND META";
  const archived = isHistoricalGuide(guide);
  return <section id="recipe" className="dg-box">
    <div className="dg-row"><h2>デッキレシピ</h2><strong>{recipe.length}種・{total}枚</strong></div>
    <p className="dg-sub">{archived ? "旧構築・掲載時の解説" : "第11弾 ローテーション"}　使用可否の確認日 {(guide.checkedOn ?? checkedOn).replaceAll("-", "/")}</p>
    {guide.note && <p className={guide.historical ? "dg-warning" : "dg-note"}><CardText>{guide.note}</CardText></p>}
    {!!outside.length && <p className="dg-warning">{catalog.asOf.replaceAll("-", "/")}時点のローテーション対象外　{outside.map(card => card.name).join("、")}</p>}
    {name === "連携ロイヤル" && <Link className="dg-link" prefetch={false} href={"/deck-guides/" + guideSlugs.証拠ロイヤル}>
      証拠ロイヤルの構築と比較する
    </Link>}
    {name === "ランプドラゴン" && <Link className="dg-link" prefetch={false} href={"/deck-guides/" + guideSlugs.ほーちゃんドラゴン}>
      大着地入りのほーちゃんドラゴンを見る
    </Link>}
    <CardList recipe={guide.recipe} prefix="base" />
    <div className="dg-sources">
      <Source url={guide.source}>{source}（{guide.date.replaceAll("-", "/")}）</Source>
      <Source url={guide.image}>{guide.author ? "投稿画像" : "元のレシピ画像"}</Source>
      <Source url={guide.portal}>公式Deck Portalで開く</Source>
    </div>
    {variant && isRotationList(variant.recipe) && <details className="dg-variant">
      <summary>別構築を見る　{variant.author}さんの40枚（X）</summary>
      <p>以下は別の採用例です。マリガン・立ち回りは上の基本構築を対象にしています。</p>
      <h3>採用枚数の違い（基本 → 別構築）</h3>
      <Changes base={recipe} next={variant.recipe} />
      <CardList recipe={variant.recipe} prefix="variant" />
      <div className="dg-sources">
        <Source url={variant.source}>Xの投稿（{variant.date.replaceAll("-", "/")}）</Source>
        <Source url={variant.portal}>別構築を公式Deck Portalで開く</Source>
      </div>
    </details>}
  </section>;
}

function Matchups({ name, stats }: { name: GuideName; stats: ReturnType<typeof guideStats> }) {
  const { rows, tier, ranking, publication } = stats;
  return <section className="dg-box" id="matchups">
    <div className="dg-row"><h2>環境データと相性</h2>{tier && <span className="dg-tag">Tier {tier}</span>}</div>
    <p className="dg-sub">{stats.environment}</p>
    <p className="dg-note">「{name}」全体の公開データです。掲載レシピ単独の戦績は集計していません。</p>
    {ranking && <>
      <div className="dg-numbers">
        {ranking.encounter && <div>遭遇率 <b>{formatEnvironmentPercent(ranking.encounter.rate)}</b> {ranking.encounter.rank}位</div>}
        {ranking.win && <div>勝率 <b>{formatEnvironmentPercent(ranking.win.rate)}</b> {ranking.win.rank}位</div>}
      </div>
      <p className="dg-sub">{formatJstDateTime(ranking.from)} ～ {formatJstDateTime(ranking.to)} JST<br />
        全ランク・全デッキ合計 {ranking.total.toLocaleString("ja-JP")} 戦</p>
    </>}
    {rows.length ? <>
      <h3>{name}を使う場合</h3>
      <ul className="dg-pairs">{rows.map(({ deck, rating }) => {
        const info = judgmentByRating.get(rating)!;
        const path = guideHref(deck);
        const label = <><DeckIcon name={deck.name} className={deck.className} size={32} />
          <DeckLabel name={deck.name} className={deck.className} /></>;
        return <li key={deck.deckId}>{path ? <Link href={path} prefetch={false}>{label}</Link> : <span>{label}</span>}
          <b className={info.color}><span aria-hidden="true">{info.mark}</span> {info.label}</b></li>;
      })}</ul>
    </> : <p className="dg-note">現在表示できる対面判定はありません。</p>}
    <details><summary>集計方法と掲載条件</summary>
      {publication && <p>Tier・相性の対象期間は{formatJstDateTime(publication.from)} ～ {formatJstDateTime(publication.to)} JST、
        公開は{formatJstDateTime(publication.date)} JSTです。</p>}
      <p>相性は同じ公開版の主要8デッキのうち、判定が掲載された対面だけを表示します。遭遇率・勝率はそれぞれ公開中の上位5件に入った場合に表示します。集計期間はTierと異なります。</p>
      <Link href="/meta" prefetch={false}>環境データの詳細を見る</Link>
    </details>
  </section>;
}

export default async function GuidePage({ params }: Props) {
  const name = resolveName((await params).slug);
  const guide = guides[name];
  const [tiers, meta, matrix, reports] = await Promise.all([
    currentTiers(), getPublicMeta(), getPublicMatchups(), listReports().catch(() => [])
  ]);
  const stats = guideStats(name, tiers, meta, matrix);
  const articles = guideReports(name, reports, stats.environment);
  const title = <span className="dg-title"><DeckIcon name={name} size={58} /><span>{name}
    <span className="dg-subtitle">{isHistoricalGuide(guide) ? "旧構築の解説" : "デッキ攻略"}</span></span></span>;
  return <PublicEnvironmentPage current="/deck-guides" title={title} description={<CardText>{guide.summary}</CardText>} related="/matchups">
    <article className="dg">
      <nav className="dg-tabs" aria-label="攻略目次">
        <Link href="/deck-guides" prefetch={false}>‹ 一覧</Link>
        <a href="#recipe">レシピ</a><a href="#mulligan">マリガン</a><a href="#plan">立ち回り</a>
        <a href="#counter">対策</a><a href="#matchups">相性{stats.tier ? "・Tier " + stats.tier : ""}</a>
      </nav>
      <Recipe name={name} />
      <section className="dg-box" id="mulligan">
        <h2>マリガンで残すカード</h2>
        <ul className="dg-keeps">{guide.mulligan.map(([id, reason]) => {
          const card = catalogById.get(id)!;
          return <li key={id}>
            <CardMention ids={[id]} label={card.name}><Image alt="" unoptimized width={318} height={412} src={"/card-images/" + id + ".webp"} /></CardMention>
            <div><CardMention ids={[id]} label={card.name} /><p><CardText>{reason}</CardText></p></div>
          </li>;
        })}</ul>
      </section>
      <section className="dg-box" id="plan">
        <h2>立ち回り</h2>
        <ol className="dg-turns">{guide.turns.map((text, i) => <li key={phases[i]}>
          <strong>{phases[i]}</strong><p><CardText>{text}</CardText></p>
        </li>)}</ol>
      </section>
      <section className="dg-box" id="counter">
        <h2>{name}への対策</h2>
        <ol className="dg-turns">{guide.counters.map((text, i) => <li key={i}>
          <strong>{i + 1}</strong><p><CardText>{text}</CardText></p>
        </li>)}</ol>
      </section>
      <Matchups name={name} stats={stats} />
      {articles.length > 0 && <section className="dg-box"><h2>関連レポート</h2>
        {articles.map(r => <Link className="dg-link" href={"/reports/" + r.slug} prefetch={false} key={r.slug}>{r.title}</Link>)}
      </section>}
      <section className="dg-box"><h2>参考資料</h2>
        <div className="dg-sources">{guide.refs.map(([label, url]) => <Source key={url} url={url}>{label}</Source>)}</div>
      </section>
      <nav className="dg-tabs" aria-label="他のデッキを探す">
        <Link href="/deck-guides" prefetch={false}>デッキ攻略一覧</Link>
        <Link href="/?view=tier#public-tier-heading" prefetch={false}>最新Tier表</Link>
        <Link href="/cards" prefetch={false}>カード検索</Link>
      </nav>
    </article>
  </PublicEnvironmentPage>;
}
