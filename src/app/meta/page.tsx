import { ChevronDown } from "lucide-react";
import { DeckIcon, DeckLabel } from "@/components/ClassIcon";
import { PublicEncounterTrends, PublicMovements } from "@/components/environment/PublicMetaTrends";
import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { deckPortrait } from "@/lib/deck-portraits";
import { formatEnvironmentPercent } from "@/lib/environment-dashboard";
import { getPublicMeta, type PublicRank } from "@/lib/public-meta";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { formatJstDateTime } from "@/lib/utils";

const description = "シャドバWBの登録戦績から、全ランクの遭遇率・勝率TOP5と遭遇率の変化を確認できます。";
export const metadata = publicPageMetadata("/meta", "シャドバWBの最新環境データ・遭遇率と勝率TOP5｜SV Match Log", description);
export const dynamic = "force-dynamic";

function Ranking({ title, rows }: { title: string; rows: PublicRank[] }) {
  return <section className="min-w-0 self-start rounded-xl border border-slate-200 bg-white px-3 pb-1">
    <h2 className="py-4 text-base font-bold min-[390px]:text-lg">{title}</h2>
    {rows.length ? <ol className="list-decimal divide-y divide-slate-200 pl-6 marker:font-bold marker:text-muted">
      {rows.map(({ name, rate }, i) => <li className="min-h-[3.75rem] py-3.5 pl-1" key={i}><div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold"><DeckIcon name={name} size={32} /><DeckLabel name={name} className={deckPortrait(name)?.leader} /></span>
        <strong className="shrink-0 tabular-nums">{formatEnvironmentPercent(rate)}</strong>
      </div></li>)}
    </ol> : <p className="text-sm text-muted">掲載条件を満たす順位がありません。</p>}
  </section>;
}

export default async function MetaPage() {
  const data = await getPublicMeta();
  const snapshot = data?.snapshot;
  const trends = snapshot?.trends;
  return <PublicEnvironmentPage current="/meta" title="最新環境データ" description={description} related="/matchups">
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-5">
      <h2 className="break-words text-base font-bold sm:text-xl">{data?.environmentName ?? "対象環境を確認中"}</h2>
      {snapshot ? <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs leading-5 sm:text-sm sm:leading-6">
        <dt>集計期間</dt><dd>
          <time className="whitespace-nowrap" dateTime={snapshot.periodStart}>{formatJstDateTime(snapshot.periodStart)}</time>
          {" ～ "}<time className="whitespace-nowrap" dateTime={snapshot.periodEnd}>{formatJstDateTime(snapshot.periodEnd)} JST</time>
        </dd>
        <dt>対戦数</dt><dd>{snapshot.totalMatches.toLocaleString("ja-JP")} 戦（全ランク）</dd>
        <dt>更新日時</dt><dd><time dateTime={snapshot.updatedAt}>{formatJstDateTime(snapshot.updatedAt)} JST</time></dd>
      </dl> : <p className="mt-2 text-sm text-muted">現在公開できる集計データはありません。</p>}
    </section>
    {snapshot && <div className="grid gap-4 sm:grid-cols-2">
      {trends && snapshot.encounters.length > 0
        ? <PublicEncounterTrends rows={snapshot.encounters} history={trends.history} periodEnd={snapshot.periodEnd} />
        : <Ranking title="遭遇率 TOP5" rows={snapshot.encounters} />}
      <Ranking title="勝率 TOP5" rows={snapshot.wins} />
    </div>}
    {snapshot && trends && <PublicMovements comparison={trends.comparison} start={snapshot.periodStart} end={snapshot.periodEnd} />}
    <details className="group min-w-0 rounded-xl border border-slate-200 bg-white text-sm">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 font-bold focus-visible:outline-offset-[-3px] [&::-webkit-details-marker]:hidden">
        集計方法と掲載条件
        <ChevronDown aria-hidden="true" size={18} className="shrink-0 text-muted group-open:rotate-180" />
      </summary>
      <dl className="mx-4 space-y-3 border-t border-slate-200 py-4 leading-6 text-muted">
        <div>
          <dt className="font-bold text-ink">集計期間</dt>
          <dd>最新環境の全ランクを対象に、30分ごとの締め時刻の直前まで、最長7日間を集計します。環境開始や能力調整の前の対戦は含めません。集計終了後はその環境の全期間が対象です。</dd>
        </div>
        <div>
          <dt className="font-bold text-ink">遭遇率</dt>
          <dd>そのデッキと当たった回数を、未分類の相手も含む総対戦数で割った割合です。</dd>
          {trends && <dd>グラフは各日の同時刻にさかのぼり、公開できる上位5件の値を表示します。掲載のない日は線をつなぎません。戦績の訂正は過去の値にも反映されます。</dd>}
        </div>
        <div>
          <dt className="font-bold text-ink">勝率</dt>
          <dd>自分と相手の両方の視点で勝率を計算し、10戦以上に登場したデッキを掲載します。同じデッキ同士の対戦は1勝1敗、掲載条件では1戦と数えます。</dd>
        </div>
        {trends && <div>
          <dt className="font-bold text-ink">増加・減少</dt>
          <dd>前後の7日間に各30戦以上あり、両期間ともその相手との対戦を3人以上が登録したデッキが対象です。TOP5圏外も含め、小さな変化を除き、丸める前の遭遇率の変化が大きい順に掲載します。</dd>
        </div>}
        <div>
          <dt className="font-bold text-ink">ランキングの掲載条件</dt>
          <dd>上位から順に、登録者が3人未満の順位以降は掲載しません。未分類のデッキは対象外です。同率のときは勝率表では対戦数が多い順、さらに同じ場合と遭遇率表ではデッキID順です。</dd>
          <dd className="mt-2">投稿された戦績の集計なので、ゲーム全体の分布とは差があります。</dd>
        </div>
      </dl>
    </details>
  </PublicEnvironmentPage>;
}
