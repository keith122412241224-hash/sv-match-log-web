import Link from "next/link";
import { cache, Suspense } from "react";
import { BookOpen, ChevronDown, ChevronRight, Swords } from "lucide-react";
import { DeckIcon, DeckLabel } from "@/components/ClassIcon";
import { judgmentByRating } from "@/components/environment-review/ReviewMatrixTable";
import { getInputEnabledEnvironments } from "@/lib/data";
import { formatEnvironmentPercent } from "@/lib/environment-dashboard";
import type { ReportSummary } from "@/lib/environment-report";
import { counterpicks, type matchingMatrix, relatedReport, uniqueOpponent } from "@/lib/public-counterpicks";
import { getPublicEncounterSnapshot } from "@/lib/public-encounter-snapshot";
import { formatJstDateTime, getMostRecentlyCreatedId } from "@/lib/utils";

type Matrix = ReturnType<typeof matchingMatrix>;
type Reports = Promise<ReportSummary[] | null>;

export const getEncounterEnvironment = cache(async () => {
  const environments = await getInputEnabledEnvironments().catch(() => []);
  const id = getMostRecentlyCreatedId(environments);
  return environments.find(item => item.id === id);
});

async function RelatedReport({ reports, environment, opponent, candidates }: {
  reports: Reports; environment: string; opponent: string; candidates: string[];
}) {
  const article = relatedReport(await reports ?? [], environment, opponent, candidates);
  return article ? <Link href={"/reports/" + article.slug} prefetch={false}
    className="flex min-h-11 items-center gap-2 text-xs font-bold text-emerald-700 hover:underline sm:text-sm">
    <BookOpen size={16} aria-hidden="true" className="shrink-0" />
    <span className="break-words">{article.title}</span>
    <ChevronRight size={16} aria-hidden="true" className="ml-auto shrink-0" />
  </Link> : null;
}

function Counters({ opponent, matrix, reports }: {
  opponent: string; matrix: Matrix; reports?: Reports;
}) {
  const { message, picks } = counterpicks(matrix, opponent);
  return (
    <div className="mx-3 border-t border-slate-200 pb-3 pt-2 sm:mx-5">
      {!picks ? <p className="text-sm text-muted">{message}</p> : <>
        <p className="break-words text-xs text-muted">{opponent}への対策候補</p>
        <ul>
          {picks.map(({ deck, rating }) => {
            const judgment = judgmentByRating.get(rating)!;
            return <li key={deck.deckId} className="flex min-h-11 items-center gap-2 font-bold">
              <DeckIcon name={deck.name} className={deck.className} size={30} />
              <DeckLabel name={deck.name} className={deck.className} />
              <span className="ml-auto shrink-0 text-emerald-700">{judgment.mark} {judgment.label}</span>
            </li>;
          })}
        </ul>
        {reports && matrix && <Suspense fallback={null}>
          <RelatedReport reports={reports} environment={matrix.environmentName}
            opponent={opponent} candidates={picks.map(({ deck }) => deck.name)} />
        </Suspense>}
      </>}
    </div>
  );
}

function compactPeriod(value: string) {
  return formatJstDateTime(value).slice(5).replace(/:00$/, "時");
}

export async function PublicEncounterCard({ matrix: pendingMatrix, reports }: {
  matrix?: Promise<Matrix>; reports?: Reports;
}) {
  const environment = await getEncounterEnvironment();
  const [snapshot, matrix] = await Promise.all([
    environment ? getPublicEncounterSnapshot(environment) : null,
    pendingMatrix ?? null
  ]);
  return <section aria-labelledby="encounter-heading" className="mt-4 text-sm">
    <div className="flex items-center justify-between gap-1">
      <h2 id="encounter-heading" className="flex items-center gap-1.5 text-[15px] font-bold min-[370px]:text-base sm:text-lg">
        <Swords className="text-emerald-700" size={19} aria-hidden="true" />よく当たる相手と対策
      </h2>
      <Link href="/meta" prefetch={false} aria-label="詳しい環境データを見る"
        className="inline-flex min-h-11 shrink-0 items-center text-xs font-bold text-emerald-700 hover:underline sm:text-sm">
        環境データ<ChevronRight size={15} aria-hidden="true" />
      </Link>
    </div>
    {snapshot ? <>
      <details className="group mb-1 text-xs text-muted">
        <summary className="flex min-h-9 cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 [&::-webkit-details-marker]:hidden">
          <span>遭遇率 TOP3</span>
          <span>{snapshot.periodStart ? compactPeriod(snapshot.periodStart) : "環境開始"} ～ {compactPeriod(snapshot.periodEnd)}</span>
          <span className="inline-flex items-center gap-0.5">{snapshot.totalMatches.toLocaleString("ja-JP")}戦
            <ChevronDown size={14} aria-hidden="true" className="group-open:rotate-180" />
          </span>
          <span className="sr-only">集計の詳細（JST）</span>
        </summary>
        <div className="pb-2 leading-5">
          <p>集計期間（JST） {snapshot.periodStart ? <time dateTime={snapshot.periodStart}>{formatJstDateTime(snapshot.periodStart)}</time> : "環境開始"}
            {" ～ "}<time dateTime={snapshot.periodEnd}>{formatJstDateTime(snapshot.periodEnd)}</time></p>
          <p>更新日時（JST） <time dateTime={snapshot.updatedAt}>{formatJstDateTime(snapshot.updatedAt)}</time></p>
        </div>
      </details>
      <ol aria-label="デッキ別の遭遇率" className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {snapshot.decks.map((deck, index) => {
          const opponent = uniqueOpponent(matrix, deck.name);
          return <li key={index}>
            <details name="encounter-counter" className="group open:bg-slate-50">
              <summary className="flex min-h-[3.75rem] cursor-pointer list-none items-center gap-1.5 px-2 py-2 hover:bg-slate-50 focus-visible:outline-offset-[-3px] min-[390px]:gap-2.5 min-[390px]:px-3 sm:px-5 [&::-webkit-details-marker]:hidden">
                <span className="w-4 shrink-0 text-center font-bold text-muted">{index + 1}</span>
                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center">
                  <DeckIcon name={deck.name} className={opponent?.className} size={36} fallback={opponent ? undefined : <Swords size={18} className="text-muted" />} />
                </span>
                <span className="text-xs font-bold min-[360px]:text-sm sm:text-base"><DeckLabel name={deck.name} className={opponent?.className} /></span>
                <span className="ml-auto shrink-0 text-base font-bold tabular-nums min-[390px]:text-lg">{formatEnvironmentPercent(deck.encounterRate)}</span>
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-emerald-50 px-1.5 py-1.5 text-xs font-bold text-emerald-800">
                  対策<ChevronDown size={14} className="group-open:rotate-180" aria-hidden="true" />
                </span>
              </summary>
              <Counters opponent={deck.name} matrix={matrix} reports={reports} />
            </details>
          </li>;
        })}
      </ol>
    </> : <p className="rounded-xl border border-slate-200 bg-white p-4 text-muted">{environment ? "現在表示できる集計データはありません。" : "新環境のデータを集計中です。"}</p>}
    <div className="flex flex-wrap items-center justify-between gap-x-1 text-[11px] text-muted sm:text-xs">
      <span>{matrix ? "相性は" + formatJstDateTime(matrix.publishedAt).slice(5, 10) + "公開の主要" + matrix.decks.length + "デッキが対象" : "この環境の相性判定を準備中です。"}</span>
      <Link href="/matchups" prefetch={false} className="ml-auto inline-flex min-h-11 items-center font-bold text-emerald-700 hover:underline">
        相性表を見る<ChevronRight size={14} aria-hidden="true" />
      </Link>
    </div>
  </section>;
}
