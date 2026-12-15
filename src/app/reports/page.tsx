import { ReportList } from "@/components/environment/ReportList";
import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { listReports } from "@/lib/public-reports";

export const dynamic = "force-dynamic";
const description = "シャドバWBのデッキ解説や動画、SV Match Logの登録戦績から読み解く週次レポートを掲載しています。";
export const metadata = publicPageMetadata("/reports", "シャドバWBの環境レポート一覧｜SV Match Log", description);
export default async function ReportsPage() {
  const reports = await listReports();
  return <PublicEnvironmentPage title="環境レポート" description={description} related="/meta" reportsIndex>
    <ReportList reports={reports} />
  </PublicEnvironmentPage>;
}
