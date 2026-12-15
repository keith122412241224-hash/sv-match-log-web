import Image from "next/image";
import Link from "next/link";
import { reportCover } from "@/lib/report-media";
import type { ReportSummary } from "@/lib/environment-report";
import { jst } from "@/lib/environment-review/publication";

export function ReportList({ reports, articleQuery = "" }: { reports: ReportSummary[]; articleQuery?: string }) {
  if (!reports.length) return <p className="text-muted">公開中の環境レポートはありません。</p>;
  return <ol className="grid gap-4">
    {reports.map(r => {
      const cover = reportCover(r);
      return <li key={r.slug} className="min-w-0 rounded-md border bg-white p-4 sm:p-5">
        <p className="text-sm text-muted"><time dateTime={r.publishedAt}>{jst(r.publishedAt)} JST</time> ／ {r.environment}</p>
        <Link prefetch={false} href={"/reports/" + r.slug + articleQuery}
          className={"mt-2 grid items-start gap-3" + (cover ? " sm:grid-cols-[12rem_minmax(0,1fr)]" : "")}>
          {cover && <Image className="h-auto w-full rounded-md" src={cover} width={1920} height={1080} alt="" unoptimized />}
          <div className="min-w-0 space-y-2 break-words">
            <h2 className="text-xl font-bold underline">{r.title}</h2>
            <p>{r.summary}</p>
          </div>
        </Link>
      </li>;
    })}
  </ol>;
}
