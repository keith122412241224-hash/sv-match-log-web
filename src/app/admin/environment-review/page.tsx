import type { ReportEntry } from "@/lib/environment-report";
import { ReportWorkspace } from "@/components/environment-review/ReportWorkspace";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminPageLayout } from "@/components/AppHeader";
import { ReviewWorkspace } from "@/components/environment-review/ReviewWorkspace";
import { MemberReleaseControls, type MemberRelease } from "@/components/environment-review/MemberReleaseControls";
import { ReviewReport } from "@/components/environment-review/ReviewReport";
import { creatorClient } from "@/lib/creator/server";
import { checkDb, publicationFor } from "@/lib/environment-review/workflow";
import { getEnvironments, getIsAdmin } from "@/lib/data";
import { selectInitialEnvironmentId } from "@/lib/environment-selection";

export const metadata = { title: "総合環境評価管理" };
export const dynamic = "force-dynamic";
export default async function ReviewAdminPage({ searchParams }: { searchParams: Promise<{ environment?: string; view?: string }> }) {
  if (!await getIsAdmin()) redirect("/");
  const environments = await getEnvironments();
  const params = await searchParams;
  const archive = params.view === "reports";
  const report = params.view === "report";
  const environment = selectInitialEnvironmentId(environments,params.environment);
  const name = environments.find(e => e.id === environment)?.name ?? "";
  let entries: ReportEntry[] = [];
  let trial = null, member: MemberRelease | null = null;
  if (environment && (report || archive)) {
    const { client } = await creatorClient();
    const [publication, release, archiveList] = await Promise.all([
      report ? publicationFor(client,environment) : null,
      client.from("environment_review_member_releases").select("edition,run_id,source_published_at,active").eq("environment_id",environment).maybeSingle(),
      archive ? client.rpc("manage_environment_report",{p_environment:environment,p_action:"list"}) : null
    ]);
    checkDb(release.error);
    if (archiveList) {checkDb(archiveList.error); entries = archiveList.data;}
    trial = publication;
    member = release.data;
  }
  return <AdminPageLayout className="min-h-screen bg-surface px-4 py-6 text-ink"><div className="mx-auto grid max-w-6xl gap-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-bold sm:text-2xl">{archive ? "週次レポートの管理" : "総合環境評価管理"}</h1>
      <Link prefetch={false} href="/admin?section=tools" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">管理ホームへ戻る</Link>
    </header>
    <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
      <form className="flex items-end gap-2" action="/admin/environment-review">
        {(archive || report) && <input type="hidden" name="view" value={archive ? "reports" : "report"} />}
        <label className="grid flex-1 gap-1 text-sm font-bold">対象環境
          <select key={environment} name="environment" className="min-h-11 w-full rounded-md border border-slate-300 bg-white px-3" defaultValue={environment} disabled={!environments.length}>
            {environments.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </label>
        <button className="min-h-11 shrink-0 rounded-md bg-ink px-4 text-sm font-bold text-white" disabled={!environments.length}>表示</button>
      </form>
      <nav aria-label="評価とレポート" className="grid grid-cols-3 gap-1 sm:flex">
        {([["", "評価を編集"], ["report", "確定版の確認・会員公開"], ["reports", "週次レポート"]] as const).map(([view, label]) =>
          <Link key={view} prefetch={false} href={{ pathname: "/admin/environment-review", query: { environment, ...(view ? { view } : {}) } }}
            aria-current={(archive ? "reports" : report ? "report" : "") === view ? "page" : undefined}
            className="inline-flex min-h-11 items-center justify-center rounded-md px-1 py-1 text-center text-xs font-semibold text-muted hover:bg-slate-50 aria-[current=page]:bg-emerald-50 aria-[current=page]:text-emerald-800 sm:px-4 sm:text-sm">{label}</Link>)}
      </nav>
    </div>
    {environment ? <>
      {archive ? <aside className="flex flex-wrap items-center gap-x-4 text-sm text-muted">
        <span>週次レポートには確定版の集計表が付きます。</span>
        <Link prefetch={false} className="inline-flex min-h-11 items-center font-semibold text-emerald-800 underline underline-offset-4" href="/admin/editorial">自由記事を作成・編集する</Link>
      </aside> : <p className="text-sm text-muted">{report
        ? "選択した環境の確定版です。内容を確認したうえで会員公開を操作してください。"
        : "編集画面で確定した版は、「確定版の確認・会員公開」で承認すると会員に表示されます。"}</p>}
      {report && trial && environment === selectInitialEnvironmentId(environments) &&
        <nav aria-label="確定版から作成" className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3">
          <strong className="w-full text-sm sm:mr-2 sm:w-auto">この確定版から作成</strong>
          {([["tier", "Tier表を作成"], ["correlation/new", "相関図を作成"]] as const).map(([path, text]) =>
            <Link key={path} prefetch={false} href={{ pathname: "/admin/creator/" + path, query: { review: trial.run_id } }}
              className="inline-flex min-h-11 items-center rounded-md border border-emerald-700 px-4 text-sm font-bold text-emerald-800 hover:bg-emerald-50">{text}</Link>)}
        </nav>}
      {archive ? <ReportWorkspace initial={entries} key={environment} environment={environment} edition={member?.active ? member.edition : null}/> :
      report ? <section aria-label="管理者限定の公開版">{trial ? <ReviewReport publication={trial}/> : <h2 className="font-bold">評価準備中</h2>}
        <MemberReleaseControls environment={environment} name={name} trial={trial && {run_id:trial.run_id,as_of:trial.as_of,published_at:trial.published_at}} member={member}/></section> :
        <ReviewWorkspace key={environment} environment={environment} environmentName={name}/>}</> : <p>選択できる環境がありません。</p>}
  </div></AdminPageLayout>;
}
