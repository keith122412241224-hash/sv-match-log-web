import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { DeckIcon, DeckLabel } from "@/components/ClassIcon";
import { HomePeriods } from "@/components/HomePeriods";
import { PersonalReviewTimes } from "@/components/analysis/PersonalReviewTimes";
import { getAnalysisAggregates } from "@/lib/analysis-data";
import { getActiveArchetypes, getCurrentUser, getDecks, type HomeDashboardData } from "@/lib/data";
import { buildHomePeriods, homeDayStart } from "@/lib/home-periods";
import { getPersonalReview } from "@/lib/personal-review-server";
import { reviewRatingLabel } from "@/lib/personal-review";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatPercent } from "@/lib/utils";

type Props = { dashboard: HomeDashboardData; environmentId: string };

export async function HomeStats({ dashboard, environmentId }: Props) {
  const dayStart = homeDayStart(new Date());
  // The dashboard already contains the last 20 games. Only request counts for
  // periods the bounded list cannot cover. The v1 RPC has an inclusive end.
  const extra = !!environmentId && dashboard.summary.total > dashboard.recent.length;
  const needsToday = extra && !dashboard.recent.some(match => Date.parse(match.played_at) < Date.parse(dayStart));
  const end = new Date(Date.parse(dayStart) + 86400000 - 1).toISOString().replace("Z", "999Z");
  const counts = (today: boolean) => getAnalysisAggregates(environmentId, "direct", {
    deckIdField: "deck", includeAllUsers: false,
    ...(today && { playedAtFrom: dayStart, playedAtTo: end })
  }, []).then(result => result.groups).catch(() => null);
  const [environmentGroups, todayGroups, decks] = await Promise.all([
    extra ? counts(false) : null, needsToday ? counts(true) : null, extra ? getDecks().catch(() => []) : []
  ]);
  const periods = buildHomePeriods({ dashboard, dayStart, environmentGroups, todayGroups, decks });
  return <HomePeriods key={[environmentId, dayStart, dashboard.recent[0]?.id].join("/")} periods={periods} />;
}

type MatchBuild = { deck_builds: { name: string } | null };

async function lastSelection(environmentId: string, matchId: string) {
  try {
    const user = await getCurrentUser();
    if (user?.is_anonymous !== false) return null;
    const client = await createSupabaseServerClient();
    // Read the build linked to this game, even if the current build has changed.
    const { data, error } = await client.from("matches").select("my_archetype_id,match_builds(deck_builds(name))")
      .eq("user_id", user.id).eq("environment_id", environmentId).eq("id", matchId)
      .abortSignal(AbortSignal.timeout(5000))
      .maybeSingle<{ my_archetype_id: string | null; match_builds: MatchBuild | MatchBuild[] | null }>();
    if (error || !data) return null;
    const link = Array.isArray(data.match_builds) ? data.match_builds[0] : data.match_builds;
    return { deckId: data.my_archetype_id, build: link?.deck_builds?.name };
  } catch {
    return null;
  }
}

export async function LastDeck({ dashboard, environmentId }: Props) {
  const last = dashboard.recent[0];
  if (!last || !environmentId) return null;
  const [selection, decks] = await Promise.all([
    lastSelection(environmentId, last.id), getActiveArchetypes().catch(() => [])
  ]);
  const active = decks.find(deck => deck.id === selection?.deckId);
  const deck = active ?? last.my_deck;
  if (!deck) return null;
  const build = selection?.build;
  const review = active ? await getPersonalReview(environmentId, active.id) : null;
  const available = new Set(decks.map(item => item.id));
  const rows = review?.status === "ready" ? review.rows.filter(row => available.has(row.opponentDeckId)) : [];
  const candidate = rows.find(row => row.highlight);
  const opponent = decks.find(item => item.id === candidate?.opponentDeckId);
  const query = new URLSearchParams({ environment: environmentId, scope: "mine", winRateMode: "direct" });
  if (active) query.set("myDeck", active.id);
  return <section className="grid min-w-0 content-start gap-4 rounded-xl border border-slate-200 bg-white p-4 text-ink sm:p-5">
    <h2 className="text-sm font-semibold text-muted">最後に使ったデッキ</h2>
    <div className="flex items-center gap-3">
      <DeckIcon name={deck.name} className={deck.class_name} size={44} />
      <div className="min-w-0">
        <h3 className="text-lg font-bold"><DeckLabel name={deck.name} className={deck.class_name} /></h3>
        {build && <p className="mt-0.5 text-sm text-muted [overflow-wrap:anywhere]">{build}</p>}
      </div>
    </div>
    {candidate && opponent && review?.status === "ready" ? <div className="grid gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
      <p className="font-bold text-amber-900">振り返り候補</p>
      <div className="flex flex-wrap items-center justify-between gap-1 font-bold">
        <span>対 <DeckLabel name={opponent.name} className={opponent.class_name} /></span>
        <span>{candidate.wins}勝{candidate.total - candidate.wins}敗</span>
      </div>
      <div className="flex flex-wrap justify-between gap-1">
        <span>環境評価　{reviewRatingLabel(candidate.rating)}</span>
        <span>自分　<strong>{formatPercent(100 * candidate.wins / candidate.total)}</strong></span>
      </div>
      <p className="text-xs text-muted">自分の使用時のみ・全構築</p>
      <PersonalReviewTimes review={review} />
    </div> : <p className="text-sm leading-6 text-muted">
      {!active ? "このデッキの対面比較は利用できません。"
        : review?.status === "unavailable" ? "環境評価との比較を取得できませんでした。"
        : review?.status === "unpublished" ? "この環境の総合環境評価はまだ公開されていません。"
        : !rows.length ? "この環境で比較できる対戦はありません。"
        : "この環境で振り返り候補に該当する対面はありません。"}
    </p>}
    <Link href={`/analysis?${query}${active ? "#personal-review" : ""}`} prefetch={false}
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-50 px-3 text-sm font-bold text-emerald-800 hover:underline">
      {active ? "対面ごとに比較する" : "戦績分析を見る"}<ArrowRight size={17} aria-hidden="true" />
    </Link>
  </section>;
}
