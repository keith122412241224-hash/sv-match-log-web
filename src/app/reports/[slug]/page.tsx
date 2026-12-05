import { notFound } from "next/navigation";
import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { ReportArticle } from "@/components/environment/ReportArticle";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { getReport } from "@/lib/public-reports";

export const dynamic = "force-dynamic";
type Props = {params: Promise<{slug: string}>};
export async function generateMetadata({params}: Props) {
  const r = await getReport((await params).slug);
  if (!r) notFound();
  const meta = publicPageMetadata("/reports/"+r.slug,r.title+"｜SV Match Log",r.summary);
  return {...meta, openGraph: {...meta.openGraph, type:"article", publishedTime:r.publishedAt, modifiedTime:r.updatedAt}};
}
export default async function ReportPage({params}: Props) {
  const r = await getReport((await params).slug);
  if (!r) notFound();
  return <PublicEnvironmentPage title={r.title} description={r.summary} related="/meta">
    <ReportArticle copy={r} facts={r.facts} publishedAt={r.publishedAt}/>
  </PublicEnvironmentPage>;
}
