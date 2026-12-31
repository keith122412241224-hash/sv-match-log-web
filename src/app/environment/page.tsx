import { isOtherDeck } from "@/lib/other-decks";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { EnvironmentFilters } from "@/components/environment/EnvironmentFilters";
import { getCurrentUser } from "@/lib/data";
import { memberReportLinks } from "@/lib/member-reports";
import { selectInitialEnvironmentId } from "@/lib/environment-selection";
import { initialDashboardPeriod } from "@/lib/environment-dashboard-period";
import { environmentHrefV4 } from "@/lib/environment-dashboard-period";
import { parseRankSelection } from "@/lib/rank-selection";
import { getEnvironmentDashboard } from "@/lib/environment-dashboard-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import type { EnvironmentDashboardV4 } from "@/lib/environment-dashboard-v4";

export const metadata = { title: "環境データ" };
export default async function EnvironmentPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  const params = await searchParams;
  if (params.tab === "reports") redirect(user?.is_anonymous === false ? memberReportLinks(params).archive : "/reports");
  if (!user || user.is_anonymous !== false) redirect("/login?message=" + encodeURIComponent("環境データは会員ログイン後に利用できます。"));
  const supabase = await createSupabaseServerClient();
  const [{ data: environments, error: environmentError }, { data: activeArchetypes, error: archetypeError }] = await Promise.all([
    supabase.from("environments")
      .select("id,name,created_at,allow_match_input,match_input_start_at,match_input_end_at,dashboard_end_at").order("created_at", { ascending: false }),
    supabase.from("deck_archetypes").select("id,name,class_name,environment_id").eq("is_active", true)
  ]);
  if (archetypeError) throw new Error("デッキ分類を取得できませんでした。");
  const environment = selectInitialEnvironmentId(environments ?? [], typeof params.environment === "string" ? params.environment : undefined);
  const rankedDecks = (activeArchetypes ?? []).filter(deck => !isOtherDeck(deck.name));
  const initialTab = params.tab === "review" ? "review" : "summary";
  let ranks;
  try { ranks = parseRankSelection(params); }
  catch { return <AppShell activeHref="/environment"><div role="alert" className="rounded-md border p-4">ランクの絞り込み条件が不正です。URLのランク指定を確認してください。</div></AppShell>; }
  const selection = { environment, period: initialDashboardPeriod(params.period, environments?.find(e => e.id === environment)?.dashboard_end_at), ranks };
  if (environment && !environmentError && ["environment", "period"].some(k => params[k] !== undefined && params[k] !== selection[k as "environment" | "period"])) redirect(environmentHrefV4(selection) + (initialTab === "summary" ? "" : `&tab=${initialTab}`));
  let dashboard: EnvironmentDashboardV4 | null = null, failed = Boolean(environmentError);
  if (environment && !failed) {
    try {
      dashboard = await getEnvironmentDashboard(selection);
    } catch { failed = true; }
  }
  return <AppShell activeHref="/environment" navigationPrefetch={false}><div className="space-y-5">
    <div><h1 className="text-2xl font-bold">環境分析</h1><p className="mt-2 text-sm leading-relaxed text-muted">SV Match Log利用者が登録した戦績の集計データです。個別ユーザーの戦績や識別情報は表示しません。集計値とあわせて件数を表示しています。</p></div>
    <EnvironmentFilters key={environmentHrefV4(selection) + initialTab} initialTab={initialTab} canViewReview environments={(environments ?? []).map(e => ({ id: e.id, name: e.name }))} activeDeckIds={rankedDecks.map(a => a.id)} trendCatalog={rankedDecks} initialSelection={selection} initialData={dashboard} initialFailed={failed} />
  </div></AppShell>;
}
