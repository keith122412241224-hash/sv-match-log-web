import { DeckIcon } from "@/components/ClassIcon";
import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { formatEnvironmentPercent } from "@/lib/environment-dashboard";
import { formatDashboardRange } from "@/lib/environment-dashboard-period";
import { getPublicMeta, type PublicRank } from "@/lib/public-meta";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { formatJstDateTime } from "@/lib/utils";

const description = "シャドバWBの最新環境でよく当たるデッキと勝率上位のデッキを、全ランクの登録戦績から集計。遭遇率・勝率の上位5件と、対戦数、集計期間を確認できます。";
export const metadata = publicPageMetadata("/meta", "シャドバWBの最新環境データ・遭遇率と勝率TOP5｜SV Match Log", description);
export const dynamic = "force-dynamic";

function Ranking({ title, rows }: { title: string; rows: PublicRank[] }) {
  return <section className="min-w-0 rounded-md border border-slate-200 bg-white p-5">
    <h2 className="mb-3 text-xl font-bold">{title}</h2>
    {rows.length ? <ol className="list-decimal divide-y divide-slate-200 pl-6 marker:font-bold marker:text-muted">
      {rows.map(({ name, rate }, i) => <li className="py-3 pl-1" key={i}><div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 font-semibold"><DeckIcon name={name} /><span className="break-words">{name}</span></span>
        <strong className="shrink-0 tabular-nums">{formatEnvironmentPercent(rate)}</strong>
      </div></li>)}
    </ol> : <p className="text-sm text-muted">掲載条件を満たす順位がありません。</p>}
  </section>;
}

export default async function MetaPage() {
  const data = await getPublicMeta();
  const snapshot = data?.snapshot;
  return <PublicEnvironmentPage current="/meta" title="シャドバWBの最新環境データ" description={description} related="/matchups">
    <section className="rounded-md border border-slate-200 bg-white p-5">
      <h2 className="text-xl font-bold">{data?.environmentName ?? "対象環境を確認中"}</h2>
      {snapshot ? <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm leading-6">
        <dt>集計期間</dt><dd>{formatDashboardRange(snapshot.periodStart, snapshot.periodEnd)}</dd>
        <dt>対戦数</dt><dd>{snapshot.totalMatches.toLocaleString("ja-JP")} 戦（全ランク）</dd>
        <dt>更新日時</dt><dd><time dateTime={snapshot.updatedAt}>{formatJstDateTime(snapshot.updatedAt)} JST</time></dd>
      </dl> : <p className="mt-2 text-sm text-muted">現在公開できる集計データはありません。</p>}
    </section>
    {snapshot && <div className="grid gap-4 sm:grid-cols-2">
      <Ranking title="遭遇率 TOP5" rows={snapshot.encounters} /><Ranking title="勝率 TOP5" rows={snapshot.wins} />
    </div>}
    <section className="space-y-2 text-sm leading-7 text-muted">
      <h2 className="text-lg font-bold text-ink">集計方法と掲載条件</h2>
      <p>対象は現在入力できる最新環境の全ランクです。30分単位の締め時刻から直近7日間を集計し、環境開始・能力調整の境界で区切ります。集計終了時刻を迎えた環境では、その環境の全期間を使います。</p>
      <p>遭遇率は、そのデッキと当たった回数を未分類の相手も含む総対戦数で割った割合です。勝率は使用側・相手側それぞれの視点で数えた勝利の割合です。同じデッキ同士の対戦は1勝1敗として数えます。</p>
      <p>勝率の掲載対象は、そのデッキが登場した登録戦績が10戦以上のものです。同じデッキ同士でも条件判定は1戦です。同率は勝率表では登録戦績の多い順、さらに並ぶ場合と遭遇率表では共通デッキID順です。</p>
      <p>各順位に3人以上の登録者の戦績が含まれる範囲を上位から掲載します。未分類デッキは順位に含めません。投稿された対戦の集計のため、ゲーム全体の分布とは差があります。</p>
    </section>
  </PublicEnvironmentPage>;
}
