import { deckComparison } from "./deck-comparison";
import { guideSlug, videoSummary } from "./report-media";
import { listArticles } from "./editorial-server";
import type { PublishedArticle } from "./editorial-article";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PublishedReport, ReportSummary } from "./environment-report";

async function read(slug: string | null) {
  const client = await createSupabaseServerClient();
  const {data, error} = await client.rpc("get_environment_reports", {p_slug: slug}).abortSignal(AbortSignal.timeout(4000));
  if (error) throw new Error("公開レポートを取得できませんでした。");
  return data;
}
// Only reports with visible source data can supply charts to the editor.
export async function listWeeklyReports(): Promise<ReportSummary[]> {
  const rows: ReportSummary[] = await read(null);
  return rows.filter(r => r.slug !== guideSlug);
}

export async function listReports(): Promise<ReportSummary[]> {
  const [reports, articles] = await Promise.all([read(null) as Promise<ReportSummary[]>, listArticles()]);
  const { slug, title, summary, publishedAt, environment } = deckComparison;
  const comparison = { slug, title, summary, publishedAt, environment, updatedAt: publishedAt };
  return [...reports.map(videoSummary), comparison, ...articles.map(row => ({ ...row, environment: "自由記事" }))]
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}
// Deduplicate the metadata and page reads within one render only.
export const getReport = cache(async (slug: string): Promise<PublishedReport | null> => {
  if (!/^\d{4}-\d{2}-\d{2}-[0-9a-f-]{36}$/.test(slug)) return null;
  const row: PublishedReport | null = await read(slug);
  return row ? videoSummary(row) : null;
});

// A stopped source must not leave a copy of its statistics in another article.
export async function articleSources(article: PublishedArticle) {
  const ids = new Set(article.blocks.flatMap(block => block.type === "stats" && block.slug !== guideSlug ? [block.slug] : []));
  const sources = await Promise.all(Array.from(ids).slice(0, 6).map(slug => getReport(slug)));
  return sources.filter((r): r is PublishedReport => !!r);
}
