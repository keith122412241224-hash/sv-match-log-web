import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { JudgmentLegend, judgmentByRating, ReviewMatrixTable } from "@/components/environment-review/ReviewMatrixTable";
import { jst } from "@/lib/environment-review/publication";
import { getPublicMatchups } from "@/lib/public-matchups";
import { publicPageMetadata } from "@/lib/public-page-metadata";

const description = "シャドバWBの最新環境で、遭遇率上位8デッキの対面相性を確認できます。管理者が公開した総合環境評価に基づき、有利から不利まで5段階で掲載します。";
export const metadata = publicPageMetadata("/matchups", "シャドバWBの最新環境相性表・デッキ別の対面評価｜SV Match Log", description);
export const dynamic = "force-dynamic";

export default async function MatchupsPage() {
  const release = await getPublicMatchups();
  return <PublicEnvironmentPage current="/matchups" title="最新環境相性表" description={description} related="/meta">
    <section className="min-w-0 rounded-md border border-slate-200 bg-white p-4 sm:p-6">
      <h2 className="text-xl font-bold">{release?.environmentName ?? "最新の環境相性表"}</h2>
      {release && <div className="my-3 text-sm leading-6 text-muted">
        <p>集計期間　{jst(release.periodStart)} ～ {jst(release.periodEnd)} JST</p>
        <p>公開日時　<time dateTime={release.publishedAt}>{jst(release.publishedAt)} JST</time></p>
      </div>}
      <p className="my-3 text-sm">縦が使用デッキ、横が対面です。－ はミラー、または公開できる判定がない対面です。</p>
      <JudgmentLegend />
      {release && release.decks.length > 4 && <p className="text-xs text-muted sm:hidden">表を左右にスクロールできます。</p>}
      {release?.decks.length ? <ReviewMatrixTable visible={release.decks} label={deck => deck.name}
        cell={(row, col) => {
          const rating = release.ratings[row.deckId][col.deckId];
          const judgment = rating === null ? undefined : judgmentByRating.get(rating);
          return judgment ? <span className={judgment.color + " relative block rounded py-1 text-lg font-bold"}>
            <span aria-hidden="true">{judgment.mark}</span><span className="sr-only">{judgment.label}</span>
          </span> : <span className="text-muted" aria-label="非掲載">－</span>;
        }} /> : <p className="py-3 text-sm text-muted">現在公開できる環境相性表はありません。</p>}
    </section>
    <section className="space-y-2 text-sm leading-7 text-muted">
      <h2 className="text-lg font-bold text-ink">相性判定の掲載条件</h2>
      <p>トップのTier表と同じ公開版から、遭遇率上位の最大8デッキを掲載します。確定時の対面が10戦以上あり、3人以上の登録者を確認できた対面に、管理者の判定を表示します。評価保留の対面は非掲載です。</p>
      <p>環境相性表は、表示した期間の戦績と評価資料に基づく判定です。次の版が公開されるまで判定は変わりません。「最新環境データ」では、進行中の環境の直近7日間を上限として、登録戦績から遭遇率と勝率を自動集計します。</p>
    </section>
  </PublicEnvironmentPage>;
}
