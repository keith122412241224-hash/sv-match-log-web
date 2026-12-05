import type { MetadataRoute } from "next";
import { currentTiers } from "@/components/environment/PublicTierCard";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sv-match-log-web.vercel.app").replace(/\/$/, "");
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const release = await currentTiers();
  // Dates of the guide's environment-review update and the published legal documents.
  // A cache refresh alone does not establish a content change on / or /meta.
  return [
    { url: SITE_URL },
    { url: SITE_URL + "/tier", ...(release && { lastModified: release.publishedAt }) },
    { url: SITE_URL + "/meta" },
    { url: SITE_URL + "/guide", lastModified: "2026-12-02" },
    { url: SITE_URL + "/privacy", lastModified: "2026-11-28" },
    { url: SITE_URL + "/terms", lastModified: "2026-11-28" }
  ];
}
