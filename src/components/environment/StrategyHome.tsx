import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, ChevronRight, Crown, Newspaper, NotebookPen } from "lucide-react";
import { DeckIcon, DeckLabel } from "@/components/ClassIcon";
import { FirstUseTerms } from "@/components/LegalLinks";
import { guideHref } from "@/lib/deck-guide-paths";
import { matchingMatrix } from "@/lib/public-counterpicks";
import { getPublicMatchups } from "@/lib/public-matchups";
import { listReports } from "@/lib/public-reports";
import { formatJstDateTime } from "@/lib/utils";
import { FeaturedReport } from "./FeaturedReport";
import { getEncounterEnvironment, PublicEncounterCard } from "./PublicEncounterCard";
import { currentTiers } from "./PublicTierCard";

const more = "inline-flex min-h-11 shrink-0 items-center gap-0.5 text-xs font-bold text-emerald-700 hover:underline sm:text-sm";
type Reports = Promise<Awaited<ReturnType<typeof listReports>> | null>;
type Tiers = Awaited<ReturnType<typeof currentTiers>>;

async function TopTier({ release }: { release: Promise<Tiers> }) {
  const tier = await release;
  const decks = tier?.decks.filter(deck => deck.tier === 1) ?? [];
  return <section aria-labelledby="public-tier-heading" className="rounded-xl border border-slate-200 bg-white px-2 pb-4 min-[380px]:px-3 sm:px-5">
    <div className="flex min-h-12 items-center justify-between gap-1">
      <h2 id="public-tier-heading" className="flex scroll-mt-6 flex-wrap items-center gap-1.5 font-bold text-amber-800">
        <Crown size={20} aria-hidden="true" /> <span className="text-lg">Tier 1</span>
        {tier && <time dateTime={tier.publishedAt} className="text-[11px] font-normal text-muted sm:text-xs">{formatJstDateTime(tier.publishedAt).slice(5, 10)} 公開</time>}
      </h2>
      <Link className={more} prefetch={false} href="/?view=tier#public-tier-heading">Tier表をすべて見る<ChevronRight size={15} aria-hidden="true" /></Link>
    </div>
    {decks.length > 0 ? <ul className="grid grid-cols-4 gap-x-0.5 gap-y-4 pt-1">
      {decks.map(deck => {
        const href = guideHref(deck);
        const style = "flex flex-col items-center gap-2 text-center text-[11px] font-bold leading-snug min-[390px]:text-xs sm:text-sm";
        const label = <>
          <span aria-hidden="true" className="flex max-w-full justify-center max-[340px]:scale-90"><DeckIcon name={deck.name} className={deck.className} size={64} /></span>
          <span className="max-w-full">
            {deck.className && deck.name !== deck.className && deck.name.endsWith(deck.className)
              ? <span className="[overflow-wrap:anywhere]">{deck.name.slice(0, -deck.className.length)}<br />{deck.className}</span>
              : <DeckLabel name={deck.name} />}
          </span>
        </>;
        return <li key={deck.className + ":" + deck.name}>{href
          ? <Link className={style + " rounded-md hover:underline"} href={href} prefetch={false} aria-label={deck.name + "の攻略"}>{label}</Link>
          : <span className={style}>{label}</span>}</li>;
      })}
    </ul> : <p className="text-sm text-muted">{tier ? "現在Tier 1に該当するデッキはありません。" : "この環境のTier表を準備中です。"}</p>}
    <Link className={more + " mt-2"} href="/deck-guides" prefetch={false}>デッキ別攻略・レシピ一覧<ChevronRight size={15} aria-hidden="true" /></Link>
  </section>;
}

async function EnvironmentOverview({ reports }: { reports: Reports }) {
  const environment = await getEncounterEnvironment();
  // TOP3 rolls independently. The Tier and matchup snapshots must belong to the same release.
  const tier = environment
    ? currentTiers().then(data => data?.environmentName === environment.name ? data : null)
    : Promise.resolve(null);
  const matrix = environment
    ? Promise.all([tier, getPublicMatchups()]).then(([release, data]) => matchingMatrix(release, data))
    : Promise.resolve(null);
  return <>
    <p className="mb-4 mt-1 break-words text-xs text-muted sm:text-sm">{environment?.name}</p>
    <Suspense fallback={<p role="status" className="min-h-40 py-4 text-muted">Tier表を読み込み中…</p>}>
      <TopTier release={tier} />
    </Suspense>
    <Suspense fallback={<p role="status" className="py-5 text-sm text-muted">遭遇率と対策を読み込み中…</p>}>
      <PublicEncounterCard matrix={matrix} reports={reports} />
    </Suspense>
  </>;
}

async function RecentReports({ reports }: { reports: Reports }) {
  const articles = await reports;
  if (!articles) return <p className="text-sm text-muted">環境レポートを取得できませんでした。</p>;
  if (!articles.length) return <p className="text-sm text-muted">公開中の環境レポートはありません。</p>;
  const now = Date.now();
  return <ol className="mt-1 grid gap-3">
    {articles.slice(0, 2).map(report => <li key={report.slug}>
      <FeaturedReport report={report} layout="compact" articleQuery="" now={now} />
    </li>)}
  </ol>;
}

export function StrategyHome() {
  // Share the published list only within this render, including article links in the matchups.
  const reports = listReports().catch(() => null);
  return <div className="mx-auto max-w-6xl px-3 pb-10 pt-5 min-[410px]:px-4 sm:pt-8">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <h1 className="text-xl font-black min-[380px]:text-2xl sm:text-3xl">シャドバWB 環境攻略</h1>
      <span className="text-xs font-bold text-muted sm:text-sm">{formatJstDateTime(new Date().toISOString()).slice(0, 10).replaceAll("/", ".")}</span>
    </div>
    <div className="grid gap-3 lg:grid-cols-[1.27fr_1fr] lg:gap-9">
      <div className="min-w-0">
        <Suspense fallback={<p role="status" className="min-h-56 py-4 text-sm text-muted">環境データを読み込み中…</p>}>
          <EnvironmentOverview reports={reports} />
        </Suspense>
      </div>
      <div className="min-w-0 lg:pt-7">
        <section aria-labelledby="latest-report">
          <div className="flex items-center justify-between">
            <h2 id="latest-report" className="flex items-center gap-2 font-bold sm:text-lg">
              <Newspaper size={19} className="text-emerald-700" aria-hidden="true" />環境レポート
            </h2>
            <Link className={more} href="/reports" prefetch={false} aria-label="環境レポート一覧を見る">一覧を見る<ChevronRight size={15} aria-hidden="true" /></Link>
          </div>
          <Suspense fallback={<p role="status" className="text-sm text-muted">環境レポートを読み込み中…</p>}>
            <RecentReports reports={reports} />
          </Suspense>
        </section>
        <section className="mt-6 space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="flex items-center gap-2 font-bold sm:text-lg">
            <NotebookPen size={19} className="text-emerald-700" aria-hidden="true" />自分の戦績も見てみる
          </h2>
          <p className="text-sm leading-6 text-muted">対戦を記録すると、自分がよく当たる相手や得意・苦手な対面を確認できます。</p>
          <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-5">
            <Link className="inline-flex min-h-11 items-center gap-1 rounded-md bg-emerald-700 px-3 text-xs font-bold text-white sm:text-sm" prefetch={false} href="/guest">
              ログインせず試す<ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link className={more} prefetch={false} href="/login?mode=signup">無料登録</Link>
            <Link className={more} prefetch={false} href="/guide">使い方</Link>
          </div>
          <FirstUseTerms />
        </section>
      </div>
    </div>
  </div>;
}
