import { ObsSources } from "@/components/creator/ObsSources";
import { requireCreatorPage } from "@/lib/creator/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "OBS表示管理", robots: { index: false, follow: false } };

export default async function ObsPage() {
  await requireCreatorPage();
  return <ObsSources />;
}
