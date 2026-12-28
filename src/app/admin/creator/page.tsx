import { LiveStudio } from "@/components/creator/LiveStudio";
import { loadEdition } from "@/lib/creator/live-edition";
import { settingsFor, type Search } from "@/lib/creator/live-output";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tier表・相関図", robots: { index: false, follow: false } };

export default async function CreatorPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  const kind = query.view === "correlation" ? "correlation" : "tier";
  const edition = await loadEdition();
  return <LiveStudio edition={edition} initialView={kind} initialSettings={settingsFor(kind, query)} />;
}
