import Link from "next/link";
import type { ReportSummary } from "@/lib/environment-report";
import { jst } from "@/lib/environment-review/publication";

export function ReportList({ reports, articleQuery = "" }: { reports: ReportSummary[]; articleQuery?: string }) {
  if (!reports.length) return <p className="rounded-md border bg-white p-5">公開中の環境レポートはありません。</p>;
  return <ol className="grid gap-4">{reports.map(r => <li key={r.slug} className="min-w-0 space-y-2 rounded-md border bg-white p-5">
    <p className="text-sm text-muted"><time dateTime={r.publishedAt}>{jst(r.publishedAt)} JST</time> ／ {r.environment}</p>
    <h2 className="break-words text-xl font-bold"><Link prefetch={false} className="underline" href={"/reports/"+r.slug+articleQuery}>{r.title}</Link></h2>
    <p className="break-words">{r.summary}</p>
  </li>)}</ol>;
}
