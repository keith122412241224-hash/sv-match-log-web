import { CardText } from "@/components/cards/CardText";
import type { ReactNode } from "react";
import { jst } from "@/lib/environment-review/publication";
import type { ReportCopy, ReportFacts, ReportRank } from "@/lib/environment-report";
import { PublishedTierList } from "./PublishedTierList";

export function Ranking({ title, rows }: { title: string; rows: ReportRank[] }) {
  if (!rows.length) return null;
  return <section className="min-w-0 space-y-4 rounded-md border bg-white p-5">
    <h2 className="text-xl font-bold">{title}</h2>
    <ol className="space-y-4">{rows.map((row, i) => <li key={i}>
      <div className="flex items-baseline justify-between gap-3 text-sm"><span className="break-all">{i+1}位　{row.name}</span>
        <strong className="tabular-nums">{row.rate.toFixed(1)}%</strong></div>
      <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded bg-slate-100">
        <div className="h-full rounded bg-emerald-700" style={{width: row.rate + "%"}} /></div>
    </li>)}</ol>
  </section>;
}
export function ReportArticle({ copy, facts, publishedAt, overview }: { overview?: ReactNode; copy: ReportCopy; facts: ReportFacts; publishedAt: string | null }) {
  return <article className="grid min-w-0 gap-6 break-words">
    <section className="rounded-md border bg-white p-5"><h2 className="text-xl font-bold">{facts.environment}</h2>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt>集計期間</dt><dd>{jst(facts.start)} ～ {jst(facts.end)} JST</dd>
        <dt>対象ランク</dt><dd>全ランク（ランク未登録を含む）</dd>
        <dt>対戦数</dt><dd>{facts.total.toLocaleString("ja-JP")}戦</dd>
        <dt>公開日</dt><dd>{publishedAt ? <time dateTime={publishedAt}>{jst(publishedAt)} JST</time> : "未公開"}</dd>
      </dl></section>
    {overview ?? <section><h2 className="mb-2 text-xl font-bold">環境の総評</h2><p className="whitespace-pre-line leading-7"><CardText>{copy.overview}</CardText></p></section>}
    <div className="grid gap-4 sm:grid-cols-2"><Ranking title="遭遇率 TOP5" rows={facts.encounters}/><Ranking title="勝率 TOP5" rows={facts.wins}/></div>
    <section className="rounded-md border bg-white p-5"><h2 className="text-xl font-bold">評価確定時のTier表</h2>
      <p className="mt-2 text-sm text-muted">評価期間　{jst(facts.tierStart)} ～ {jst(facts.end)} JST</p><PublishedTierList decks={facts.tiers}/></section>
    {copy.highlights && <section><h2 className="mb-2 text-xl font-bold">環境の注目点</h2><p className="whitespace-pre-line leading-7"><CardText>{copy.highlights}</CardText></p></section>}
    <section className="space-y-2 text-sm leading-7 text-muted"><h2 className="text-lg font-bold text-ink">集計方法と注意事項</h2>
      <p>掲載値は評価確定時の登録戦績に基づきます。遭遇率は相手として登場した回数を未分類を含む総対戦数で割った割合です。勝率は使用側と相手側の両視点で数え、同じデッキ同士は1勝1敗、掲載条件では1戦と数えます。</p>
      <p>各順位は10戦以上・登録者3人以上を確認できる範囲で掲載します。遭遇率は相手として記録した登録者を対象とします。条件を確認できない順位以降は省略します。登録者のプレイ傾向を含むため、ゲーム全体の分布とは異なる場合があります。</p></section>
  </article>;
}
