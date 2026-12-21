import { guideSlugs } from "@/lib/deck-guide-paths";
import { listReports } from "@/lib/public-reports";
import type { MetadataRoute } from "next";
import { getPublicMatchups } from "@/lib/public-matchups";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sv-match-log-web.vercel.app").replace(/\/$/, "");
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [release, reports] = await Promise.all([getPublicMatchups(), listReports()]);
  // Dates of the guide's environment-review update and the published legal documents.
  // A cache refresh alone does not establish a content change on / or /meta.
  return [
    { url: SITE_URL },
    { url: SITE_URL + "/matchups", ...(release && { lastModified: release.publishedAt }) },
    { url: SITE_URL + "/meta" },
    { url: SITE_URL + "/cards" },
    { url: SITE_URL + "/deck-guides" },
    ...Object.values(guideSlugs).map(slug => ({ url: SITE_URL + "/deck-guides/" + slug })),
    { url: SITE_URL + "/reports" },
    ...reports.map(r => ({url: SITE_URL + "/reports/" + r.slug, lastModified: r.updatedAt})),
    { url: SITE_URL + "/guide", lastModified: "2026-12-21" },
    { url: SITE_URL + "/privacy", lastModified: "2026-11-28" },
    { url: SITE_URL + "/terms", lastModified: "2026-11-28" }
  ];
}
