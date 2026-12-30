import { MatchEnvironmentNotice } from "@/components/MatchEnvironmentNotice";
import { Suspense } from "react";
import { HomeStats, LastDeck } from "@/components/HomeInsights";
import { LegalLinks } from "@/components/LegalLinks";
import { GameRightsNotice } from "@/components/GameRightsNotice";
import { LatestReport } from "@/components/environment/LatestReport";
import { PublicHeader } from "@/components/environment/PublicHeader";
import { StrategyHome } from "@/components/environment/StrategyHome";
import { PublicTierCard } from "@/components/environment/PublicTierCard";
import { RankBadge } from "@/components/RankBadge";
import { MatchActions, MatchActionsProvider } from "@/components/matches/MatchActions";
import { selectInitialEnvironmentId } from "@/lib/environment-selection";
import Link from "next/link";
import { BookOpen, ListPlus, Search, Trophy } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DeckWithClassIcon } from "@/components/ClassIcon";
import { EnvironmentFilter } from "@/components/EnvironmentFilter";
import { GuestImportPrompt } from "@/components/guest/GuestImportPrompt";
import { OnboardingPanel } from "@/components/onboarding/OnboardingPanel";
import { StatCard } from "@/components/StatCard";
import { RESULT_LABELS, TURN_ORDER_LABELS } from "@/lib/constants";
import { getCurrentUser, getEnvironments, getHomeDashboard } from "@/lib/data";
import { formatJstDateTime, formatPercent } from "@/lib/utils";

import { publicPageMetadata } from "@/lib/public-page-metadata";

export const metadata = publicPageMetadata("/", "シャドバWBの最新環境・Tier表・戦績管理｜SV Match Log",
  "シャドバWBの最新Tier表と、登録戦績から集計したデッキ別の遭遇率・勝率を公開。無料の戦績管理で自分の勝率やデッキ相性も確認できます。");

export default async function HomePage({
  searchParams
}: {
  searchParams: Promise<{ environment?: string; view?: string }>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (!user || params.view === "tier") {
    return <LandingPage fullTier={params.view === "tier"} member={user?.is_anonymous === false} />;
  }

  const environments = await getEnvironments("strict");
  if (!environments?.length) {
    return <AppShell activeHref="/" navigationPrefetch={false}><MatchEnvironmentNotice title="ホーム" empty={environments !== null} /></AppShell>;
  }
  const selectedEnvironmentId = selectInitialEnvironmentId(environments, params.environment);
  const member = user.is_anonymous === false;
  let dashboard;
  try {
    dashboard = await getHomeDashboard(selectedEnvironmentId, member ? 20 : 10);
  } catch {
    return (
      <AppShell activeHref="/">
        <div className="grid gap-4">
          <h1 className="text-2xl font-bold text-ink">ホーム</h1>
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">戦績データを取得できませんでした。再度お試しください。</p>
          <a className="font-semibold text-ink underline" href={selectedEnvironmentId ? `/?environment=${encodeURIComponent(selectedEnvironmentId)}` : "/"}>再読み込み</a>
        </div>
      </AppShell>
    );
  }
  const { summary } = dashboard;
  const recent = dashboard.recent.slice(0, 10);
  const selectedEnvironmentName = environments.find((environment) => environment.id === selectedEnvironmentId)?.name;

  return (
    <AppShell activeHref="/">
      <div className={member ? "grid min-w-0 grid-cols-1 gap-4" : "grid gap-6"}>
        <div className="grid gap-3 lg:grid-cols-[2fr_3fr] lg:items-center lg:gap-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-start lg:gap-5">
              <h1 className="text-2xl font-bold text-ink">ホーム</h1>
              <Link href="/matches" prefetch={false} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-ink px-4 text-sm font-bold text-white">
                <ListPlus size={18} aria-hidden="true" />戦績を入力する
              </Link>
            </div>
            <div className="flex flex-wrap gap-x-4">
              {user.is_anonymous === false && (
                <Link prefetch={false} href="/environment?tab=review"
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-emerald-700 hover:underline">
                  <Trophy size={16} aria-hidden="true" />最新Tier表（会員向け総合環境評価）
                </Link>
              )}
              <Link prefetch={false} href="/cards"
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-emerald-700 hover:underline">
                <Search size={16} aria-hidden="true" />カード検索
              </Link>
            </div>
            {!member && <p className="mt-1 text-sm text-muted">
              {selectedEnvironmentName ? `${selectedEnvironmentName} の戦績を表示しています。` : "環境を作成すると戦績を表示できます。"}
            </p>}
          </div>
          {member ? <form action="/" className="flex min-w-0 items-center gap-2 lg:justify-end">
            <select name="environment" aria-label="表示する環境" defaultValue={selectedEnvironmentId} key={selectedEnvironmentId}
              className="min-h-11 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 text-base font-semibold text-ink [font-family:sans-serif] lg:max-w-sm">
              {environments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <button className="min-h-11 shrink-0 rounded-md border border-slate-300 bg-white px-3 text-sm font-bold text-ink" type="submit">表示</button>
          </form> : <LatestReport placement="guest" />}
        </div>

        {!member && <EnvironmentFilter basePath="/" environments={environments} selectedEnvironmentId={selectedEnvironmentId} />}

        <GuestImportPrompt key={user.id} ownerId={user.id} />

        {summary.total === 0 ? <OnboardingPanel /> : null}

        {member ? (
          <div className={recent.length ? "grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[3fr_2fr]" : "grid grid-cols-1"}>
            <Suspense key={selectedEnvironmentId} fallback={<p role="status" className="min-h-48 text-sm text-muted">戦績を集計中…</p>}>
              <HomeStats dashboard={dashboard} environmentId={selectedEnvironmentId} />
            </Suspense>
            <Suspense key={recent[0]?.id} fallback={<p role="status" className="text-sm text-muted">最後のデッキを確認中…</p>}>
              <LastDeck dashboard={dashboard} environmentId={selectedEnvironmentId} />
            </Suspense>
          </div>
        ) : <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard label="総試合数" value={`${summary.total}`} />
          <StatCard label="勝利数" value={`${summary.wins}`} />
          <StatCard label="勝率" value={formatPercent(summary.winRate)} />
          <StatCard label="先攻勝率" value={formatPercent(summary.firstWinRate)} />
          <StatCard label="後攻勝率" value={formatPercent(summary.secondWinRate)} />
        </section>}

        <MatchActionsProvider><section className="rounded-md border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <h2 className="font-bold text-ink">最近10戦</h2>
            <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-700 hover:underline" prefetch={false} href={member && selectedEnvironmentId ? `/analysis?environment=${encodeURIComponent(selectedEnvironmentId)}` : "/analysis"}>
              戦績分析を見る
            </Link>
          </div>
          {recent.length === 0 ? (
            <div className="p-4 text-sm text-muted">この環境の戦績はまだありません。</div>
          ) : (
            <>
              <div className="grid gap-2 p-3 md:hidden">
                {recent.map((match) => (
                  <article className="rounded-md border border-slate-200 bg-slate-50 p-3" key={match.id}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-muted">{formatJstDateTime(match.played_at)}</div>
                        <div className="mt-1 truncate text-xs text-muted">{match.environment?.name ?? "環境なし"}</div>
                      </div>
                      <span className={match.result === "win" ? "shrink-0 font-bold text-emerald-700" : "shrink-0 font-bold text-red-700"}>
                        {RESULT_LABELS[match.result]}
                      </span>
                    </div>
                    <div className="mt-3 grid gap-2 text-sm">
                      <div className="min-w-0 [&>span]:max-w-full [&>span>span:last-child]:break-words [&>span>span:last-child]:whitespace-normal">
                        <div className="mb-1 text-xs font-semibold text-muted">使用デッキ</div>
                        {match.my_deck ? <DeckWithClassIcon className={match.my_deck.class_name} name={match.my_deck.name} /> : "-"}
                      </div>
                      <div className="min-w-0 [&>span]:max-w-full [&>span>span:last-child]:break-words [&>span>span:last-child]:whitespace-normal">
                        <div className="mb-1 text-xs font-semibold text-muted">相手デッキ</div>
                        {match.opponent_deck ? <DeckWithClassIcon className={match.opponent_deck.class_name} name={match.opponent_deck.name} /> : "-"}
                      </div>
                    </div>
                    <div className="mt-2"><RankBadge rank={match} /></div>
                    <div className="mt-2 flex items-center justify-between text-xs font-semibold text-muted">{TURN_ORDER_LABELS[match.turn_order]}<MatchActions matchId={match.id} /></div>
                  </article>
                ))}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="bg-slate-50 text-muted">
                    <tr>
                      <th className="px-4 py-3">日時</th>
                      <th className="px-4 py-3">環境</th>
                      <th className="px-4 py-3">使用デッキ</th>
                      <th className="px-4 py-3">相手デッキ</th>
                      <th className="px-4 py-3">自分のランク</th>
                      <th className="px-4 py-3">先後</th>
                      <th className="px-4 py-3">結果</th>
                      <th className="relative px-2 py-3"><span className="sr-only">操作</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((match) => (
                      <tr className="border-t border-slate-100" key={match.id}>
                        <td className="px-4 py-3">{formatJstDateTime(match.played_at)}</td>
                        <td className="px-4 py-3">{match.environment?.name ?? "環境なし"}</td>
                        <td className="px-4 py-3 font-semibold">
                          {match.my_deck ? <DeckWithClassIcon className={match.my_deck.class_name} name={match.my_deck.name} /> : "-"}
                        </td>
                        <td className="px-4 py-3">
                          {match.opponent_deck ? <DeckWithClassIcon className={match.opponent_deck.class_name} name={match.opponent_deck.name} /> : "-"}
                        </td>
                        <td className="px-4 py-3"><RankBadge rank={match} /></td>
                        <td className="px-4 py-3">{TURN_ORDER_LABELS[match.turn_order]}</td>
                        <td className="px-4 py-3">
                          <span className={match.result === "win" ? "font-bold text-emerald-700" : "font-bold text-red-700"}>
                            {RESULT_LABELS[match.result]}
                          </span>
                        </td>
                        <td className="px-2 py-3"><MatchActions matchId={match.id} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section></MatchActionsProvider>

        {member && <LatestReport placement="member" />}
        <GuideLinkCard />
      </div>
    </AppShell>
  );
}

function LandingPage({ fullTier, member }: { fullTier: boolean; member: boolean }) {
  return (
    <main className="min-h-screen bg-surface text-ink">
      <PublicHeader landing={fullTier} current={fullTier ? undefined : "/"} member={member} />
      {fullTier ? (
        <>
          <h1 className="sr-only">シャドバWBの最新Tier表</h1>
          <div className="pt-6"><PublicTierCard member={member} /></div>
          <LatestReport placement="landing" />
          <section className="mx-auto max-w-6xl px-4 pb-10">
            <GuideLinkCard />
          </section>
        </>
      ) : <StrategyHome />}

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-4">
          <div className="flex justify-end"><LegalLinks /></div>
          <GameRightsNotice />
        </div>
      </footer>
    </main>
  );
}

function GuideLinkCard() {
  return (
    <section className="rounded-md border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-muted">
            <BookOpen size={16} aria-hidden="true" />
            初めての方へ
          </div>
          <h2 className="mt-2 text-xl font-bold text-ink">使い方を画像付きで確認できます</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            戦績の入力方法や、デッキ別の勝率、対面勝率表、最新Tier表の見方を紹介します。
          </p>
        </div>
        <Link className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white px-5 text-sm font-bold text-ink hover:bg-slate-50" href="/guide" prefetch={false}>
          使い方を見る
        </Link>
      </div>
    </section>
  );
}
