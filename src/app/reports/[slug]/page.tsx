import { notFound } from "next/navigation";
import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { ReportArticle } from "@/components/environment/ReportArticle";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { getReport } from "@/lib/public-reports";
import Link from "next/link";
import { renderDeckGuide } from "./DeckGuideMedia";

export const dynamic = "force-dynamic";
type Props = {params: Promise<{slug: string}>};
export async function generateMetadata({params}: Props) {
  const r = await getReport((await params).slug);
  if (!r) notFound();
  const meta = publicPageMetadata("/reports/"+r.slug,r.title+"｜SV Match Log",r.summary);
  return {...meta, openGraph: {...meta.openGraph, type:"article", publishedTime:r.publishedAt, modifiedTime:r.updatedAt}};
}
export default async function ReportPage({params, searchParams}: Props & {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const r = await getReport((await params).slug);
  if (!r) notFound();
  const query = await searchParams;
  const back = new URLSearchParams({ tab: "reports" });
  for (const key of ["environment", "period", "ranks"]) {
    const value = query[key];
    if (typeof value === "string") back.set(key, value);
  }
  return <PublicEnvironmentPage title={r.title} description={r.summary} related="/meta">
    {query.tab === "reports" && <Link prefetch={false} className="w-fit text-sm font-semibold underline" href={"/environment?"+back}>環境レポートタブに戻る</Link>}
    <ReportArticle copy={r} facts={r.facts} publishedAt={r.publishedAt}
      overview={renderDeckGuide(r.slug, r.overview)} />
  </PublicEnvironmentPage>;
}
