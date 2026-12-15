import Link from "next/link";
import { AdminPageLayout } from "@/components/AppHeader";
import { EditorialWorkspace } from "@/components/environment-review/EditorialWorkspace";
import { requireCreatorPage } from "@/lib/creator/server";
import { getReport, listWeeklyReports } from "@/lib/public-reports";
import type { PublishedReport } from "@/lib/environment-report";

export const metadata = { title: "環境レポート｜自由記事", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function EditorialPage() {
  await requireCreatorPage();
  const reports = await listWeeklyReports();
  const sources: PublishedReport[] = [];
  for (let i = 0; i < reports.length; i += 6) {
    const batch = await Promise.all(reports.slice(i, i + 6).map(r => getReport(r.slug)));
    for (const source of batch) if (source) sources.push(source);
  }
  return <AdminPageLayout className="min-h-screen bg-surface px-4 py-6 text-ink">
    <div className="mx-auto grid max-w-6xl gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">環境レポート｜自由記事</h1>
        <nav className="flex flex-wrap gap-4 text-sm underline">
          <Link href="/admin/environment-review?view=reports">週次レポートの管理</Link>
          <Link href="/admin?section=tools">運用ツールへ戻る</Link>
        </nav>
      </header>
      <EditorialWorkspace sources={sources} />
    </div>
  </AdminPageLayout>;
}
