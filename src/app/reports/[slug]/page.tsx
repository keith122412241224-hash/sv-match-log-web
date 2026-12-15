import { getArticle } from "@/lib/editorial-server";
import { articleImageUrl, isArticleSlug } from "@/lib/editorial-article";
import { EditorialBody } from "@/components/environment/EditorialBody";
import { jst } from "@/lib/environment-review/publication";
import { notFound } from "next/navigation";
import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { ReportArticle } from "@/components/environment/ReportArticle";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { getReport, articleSources } from "@/lib/public-reports";
import Link from "next/link";
import { renderDeckGuide } from "./DeckGuideMedia";

export const dynamic = "force-dynamic";
type Props = {params: Promise<{slug: string}>};
async function published(slug: string) {
  return isArticleSlug(slug) ? getArticle(slug) : getReport(slug);
}
export async function generateMetadata({params}: Props) {
  const r = await published((await params).slug);
  if (!r) notFound();
  const meta = publicPageMetadata("/reports/"+r.slug,r.title+"｜SV Match Log",r.summary);
  const openGraph = { ...meta.openGraph, type: "article" as const, publishedTime: r.publishedAt, modifiedTime: r.updatedAt };
  if (!("cover" in r) || !r.cover) return { ...meta, openGraph };
  const images = [{ url: articleImageUrl(r.cover), alt: r.title }];
  return { ...meta, openGraph: { ...openGraph, images },
    twitter: { card: "summary_large_image" as const, title: r.title, description: r.summary, images } };
}
export default async function ReportPage({params, searchParams}: Props & {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const r = await published((await params).slug);
  if (!r) notFound();
  const query = await searchParams;
  const back = new URLSearchParams({ tab: "reports" });
  for (const key of ["environment", "period", "ranks"]) {
    const value = query[key];
    if (typeof value === "string") back.set(key, value);
  }
  return <PublicEnvironmentPage title={r.title} description={r.summary} related="/meta">
    {query.tab === "reports" && <Link prefetch={false} className="w-fit text-sm font-semibold underline" href={"/environment?"+back}>環境レポートタブに戻る</Link>}
    {"blocks" in r ? <>
      <p className="text-sm text-muted"><time dateTime={r.publishedAt}>{jst(r.publishedAt)} JST</time> ／ 自由記事</p>
      <EditorialBody content={r} sources={await articleSources(r)} />
    </> : <ReportArticle copy={r} facts={r.facts} publishedAt={r.publishedAt}
      overview={renderDeckGuide(r.slug, r.overview)} />}
  </PublicEnvironmentPage>;
}
