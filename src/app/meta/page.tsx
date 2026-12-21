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
    <section className="space-y-2 text-sm leading-7 text-muted">
      <h2 className="text-lg font-bold text-ink">集計方法と掲載条件</h2>
      <p>対象は現在入力できる最新環境の全ランクです。30分単位の締め時刻を含めず直近7日間を集計し、環境開始・能力調整の境界で区切ります。集計終了時刻を迎えた環境では、その環境の全期間を使います。</p>
      <p>遭遇率は、そのデッキと当たった回数を未分類の相手も含む総対戦数で割った割合です。勝率は使用側・相手側それぞれの視点で数えた勝利の割合です。同じデッキ同士の対戦は1勝1敗として数えます。</p>
      {trends && <>
        <p>推移は、今回の遭遇率上位デッキについて、直近7日分を各日の同時刻で再集計します。各時点で公開条件を満たすTOP5の値だけを表示し、値のない日は線をつなぎません。過去の戦績を訂正するとグラフも変わります。</p>
        <p>増加・減少は、今回とその直前の7日間にそれぞれ30戦以上あるときに比較します。TOP5に限らず、両期間で相手として登場したデッキのうち、遭遇率が0.5ポイント以上変わったものを変化の大きい順に掲載します。比較には両期間とも、その相手との対戦を登録した人が3人以上必要です。</p>
      </>}
      <p>勝率の掲載対象は、そのデッキが登場した登録戦績が10戦以上のものです。同じデッキ同士でも条件判定は1戦です。同率は勝率表では登録戦績の多い順、さらに並ぶ場合と遭遇率表では共通デッキID順です。</p>
      <p>各順位に3人以上の登録者の戦績が含まれる範囲を上位から掲載します。未分類デッキは順位に含めません。投稿された対戦の集計のため、ゲーム全体の分布とは差があります。</p>
    </section>
  </PublicEnvironmentPage>;
}
