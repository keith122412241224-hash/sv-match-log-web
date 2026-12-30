import { LiveWindow } from "@/components/creator/LiveWindow";
import { LiveStudio } from "@/components/creator/LiveStudio";
import { loadEdition } from "@/lib/creator/live-edition";
import { settingsFor, type Search } from "@/lib/creator/live-output";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tier表・相関図", robots: { index: false, follow: false } };

export default async function CreatorPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  const kind = query.view === "correlation" ? "correlation" : "tier";
  const edition = await loadEdition();
  const options = { initialView: kind, initialSettings: settingsFor(kind, query) } as const;
  const studio = <LiveStudio edition={edition} {...options} />;
  if (edition.expiresAt == null) return studio;
  return <LiveWindow expiresAt={edition.expiresAt} fallback={
    <LiveStudio edition={{ source: null, error: "対象環境が切り替わりました。「最新を取得」を押してください。" }} {...options} />
  }>{studio}</LiveWindow>;
}
