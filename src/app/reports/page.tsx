import Link from "next/link";
import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { jst } from "@/lib/environment-review/publication";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { listReports } from "@/lib/public-reports";

export const dynamic = "force-dynamic";
const description = "SV Match Logの実戦データから、シャドバWBの環境ごとのデッキ分布・勝率・Tier表を振り返れます。";
export const metadata = publicPageMetadata("/reports", "シャドバWBの環境レポート一覧｜SV Match Log", description);
export default async function ReportsPage() {
  const reports = await listReports();
  return <PublicEnvironmentPage title="環境レポート" description={description} related="/meta" reportsIndex>
    {!reports.length ? <p className="rounded-md border bg-white p-5">公開中の環境レポートはありません。</p> :
      <ol className="grid gap-4">{reports.map(r => <li key={r.slug} className="min-w-0 space-y-2 rounded-md border bg-white p-5">
        <p className="text-sm text-muted"><time dateTime={r.publishedAt}>{jst(r.publishedAt)} JST</time> ／ {r.environment}</p>
        <h2 className="break-words text-xl font-bold"><Link prefetch={false} className="underline" href={"/reports/"+r.slug}>{r.title}</Link></h2>
        <p className="break-words">{r.summary}</p></li>)}</ol>}
  </PublicEnvironmentPage>;
}
