import { CardText } from "@/components/cards/CardText";
import { getArticle } from "@/lib/editorial-server";
import Image from "next/image";
import { guideSlug, reportCover } from "@/lib/report-media";
import { isArticleSlug } from "@/lib/editorial-article";
import { EditorialBody } from "@/components/environment/EditorialBody";
import { jst } from "@/lib/environment-review/publication";
import { notFound } from "next/navigation";
import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { ReportArticle } from "@/components/environment/ReportArticle";
import { memberReportLinks } from "@/lib/member-reports";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { getReport, articleSources } from "@/lib/public-reports";
import Link from "next/link";
import { renderDeckGuide } from "./DeckGuideMedia";
import { ReportXLink } from "../ReportXLink";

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
  const cover = reportCover(r);
  if (!cover) return { ...meta, openGraph };
  const images = [{ url: cover, alt: r.title }];
  return { ...meta, openGraph: { ...openGraph, images },
    twitter: { card: "summary_large_image" as const, title: r.title, description: r.summary, images } };
}
export default async function ReportPage({params, searchParams}: Props & {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const r = await published((await params).slug);
  if (!r) notFound();
  const cover = reportCover(r);
  const query = await searchParams;
  return <PublicEnvironmentPage title={<CardText>{r.title}</CardText>} description={<CardText>{r.summary}</CardText>} related="/meta">
    {query.tab === "reports" && <Link prefetch={false} className="w-fit text-sm font-semibold underline" href={memberReportLinks(query).archive}>環境レポート一覧に戻る</Link>}
    {"blocks" in r ? <>
      <p className="text-sm text-muted"><time dateTime={r.publishedAt}>{jst(r.publishedAt)} JST</time> ／ 自由記事</p>
      <EditorialBody content={r} sources={await articleSources(r)} />
    </> : <>
      {cover && <Image className="h-auto w-full rounded-lg" src={cover} width={1920} height={1080}
        alt={r.slug === guideSlug ? "今作るならどれ？ 強さ・ローテ落ち・生成コスト" : "能力調整後の1,287戦を分析。ランプドラゴンが最多"} unoptimized loading="eager" />}
      {r.slug === guideSlug ? <>
        <p className="text-sm text-muted"><time dateTime={r.publishedAt}>{jst(r.publishedAt)} JST</time> ／ ゆっきー</p>
        {renderDeckGuide(r.slug, r.overview)}
      </> : <ReportArticle copy={r} facts={r.facts} publishedAt={r.publishedAt} />}
    </>}
    <ReportXLink />
  </PublicEnvironmentPage>;
}
