import { MatchEnvironmentNotice } from "@/components/MatchEnvironmentNotice";
import { redirect } from "next/navigation";
import { selectInitialEnvironmentId } from "@/lib/environment-selection";
import { AppShell } from "@/components/AppShell";
import { parseRankSelection, serializeRankSelection } from "@/lib/rank-selection";
import { getCurrentUser, getEnvironments } from "@/lib/data";

// Preserve bookmarked scopes without running a second matchup query.
export default async function MatrixPage({
  searchParams
}: {
  searchParams: Promise<{ environment?: string | string[]; scope?: string | string[]; rank?: string | string[]; ranks?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [params, environments] = await Promise.all([searchParams, getEnvironments("strict")]);
  if (!environments?.length) {
    return <AppShell navigationPrefetch={false}><MatchEnvironmentNotice title="対面勝率表" empty={environments !== null} /></AppShell>;
  }
  const all = user.is_anonymous === false && (params.scope === undefined || params.scope === "all");
  let ranks;
  try { ranks = parseRankSelection(params); }
  catch { return <AppShell><p role="alert">ランクの絞り込み条件が不正です。最低1区分を選択してください。</p></AppShell>; }
  if (params.environment !== undefined && (typeof params.environment !== "string" || !environments.some(e => e.id === params.environment))) {
    return <AppShell><p role="alert">環境の指定が不正です。</p></AppShell>;
  }
  const environment = selectInitialEnvironmentId(environments, params.environment);
  const query = new URLSearchParams({ ranks: serializeRankSelection(ranks) });
  if (environment) query.set("environment", environment);
  if (all) redirect(`/environment?tab=review&${query}#review-matrix`);
  redirect(`/analysis?scope=mine&${query}#personal-matrix`);
}
