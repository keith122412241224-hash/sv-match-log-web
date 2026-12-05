import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PublishedReport, ReportSummary } from "./environment-report";

async function read(slug: string | null) {
  const client = await createSupabaseServerClient();
  const {data, error} = await client.rpc("get_environment_reports", {p_slug: slug}).abortSignal(AbortSignal.timeout(4000));
  if (error) throw new Error("公開レポートを取得できませんでした。");
  return data;
}
export async function listReports(): Promise<ReportSummary[]> { return await read(null); }
// Deduplicate the metadata and page reads within one render only.
export const getReport = cache(async (slug: string): Promise<PublishedReport | null> => {
  if (!/^\d{4}-\d{2}-\d{2}-[0-9a-f-]{36}$/.test(slug)) return null;
  return await read(slug);
});
