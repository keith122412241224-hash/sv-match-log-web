import { redirect } from "next/navigation";
import { getCurrentUser, getEnvironments, getIsAdmin } from "@/lib/data";
import { getEnvironmentDashboard } from "@/lib/environment-dashboard-data";
import { initialDashboardPeriod } from "@/lib/environment-dashboard-period";
import { environmentHrefV4 } from "@/lib/environment-dashboard-period";
import { LiveWindow } from "@/components/creator/LiveWindow";
import { selectLiveEnvironment } from "@/lib/environment-selection";
import { parseRankSelection } from "@/lib/rank-selection";
import { ObsEnvironmentView } from "@/components/environment/ObsEnvironmentView";
import { getObsEnvironmentMatchups, type ObsMatchups } from "@/lib/obs-environment-matchups";

export const metadata = { title: "OBS 環境データ", robots: { index: false, follow: false } };

function Message({ children }: { children: React.ReactNode }) {
  return <main className="min-h-screen bg-slate-950 p-8 text-2xl text-white"><h1 className="mb-5 font-bold">SV Match Log · 環境データ</h1><p role="alert">{children}</p></main>;
}

export default async function ObsEnvironmentPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!user || user.is_anonymous !== false) redirect("/login?message=" + encodeURIComponent("OBS表示には管理者ログインが必要です。ログイン後、OBS表示のURLを開き直してください。"));
  if (!await getIsAdmin()) redirect("/");
  const [params, environments] = await Promise.all([searchParams, getEnvironments("strict")]);
  let ranks;
  try { ranks = parseRankSelection(params); }
  catch { return <Message>ランクの絞り込み条件が不正です。URLのランク指定を確認してください。</Message>; }
  if (!environments) return <Message>対象環境を取得できませんでした。再読み込みしてください。</Message>;
  const current = selectLiveEnvironment(environments);
  const requested = params.environment;
  const selected = environments.find(e => e.id === (requested ?? current?.id));
  if (!selected) return <Message>{requested === undefined
    ? "受付中の環境がありません。受付開始後に再読み込みしてください。"
    : "指定した環境が見つかりません。URLの環境指定を確認してください。"}</Message>;
  const selection = { environment: selected.id, period: initialDashboardPeriod(params.period, selected.dashboard_end_at), ranks };
  if (["environment", "period"].some(k => params[k] !== undefined && params[k] !== selection[k as "environment" | "period"])) {
    redirect(`/admin/obs${environmentHrefV4(selection)}`);
  }
  let dashboard;
  try { dashboard = await getEnvironmentDashboard(selection); }
  catch { return <Message>環境データを取得できませんでした。時間をおいてページを再読み込みしてください。</Message>; }
  let matchups: ObsMatchups | null = null;
  try { matchups = await getObsEnvironmentMatchups(dashboard); }
  catch { /* Preserve the upper dashboard and display a separate matchup error. */ }
  // Keep manually pinned history available but distinguish it from the live URL.
  const name = selected.id === current?.id ? selected.name : selected.name + "（現環境以外）";
  const view = <ObsEnvironmentView data={dashboard} environmentName={name} matchups={matchups} />;
  if (selected.id !== current?.id || current.expiresAt === null) return view;
  if (Date.now() >= current.expiresAt) return <Message>対象環境が切り替わりました。再読み込みしてください。</Message>;
  return <LiveWindow expiresAt={current.expiresAt}>{view}</LiveWindow>;
}
