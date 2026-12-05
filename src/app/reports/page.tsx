import { ReportList } from "@/components/environment/ReportList";
import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { listReports } from "@/lib/public-reports";

export const dynamic = "force-dynamic";
const description = "SV Match Logの実戦データから、シャドバWBの環境ごとのデッキ分布・勝率・Tier表を振り返れます。";
export const metadata = publicPageMetadata("/reports", "シャドバWBの環境レポート一覧｜SV Match Log", description);
export default async function ReportsPage() {
  const reports = await listReports();
  return <PublicEnvironmentPage title="環境レポート" description={description} related="/meta" reportsIndex>
    <ReportList reports={reports} />
  </PublicEnvironmentPage>;
}
