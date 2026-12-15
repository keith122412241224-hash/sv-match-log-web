import Image from "next/image";
import Link from "next/link";
import { reportCover } from "@/lib/report-media";
import type { ReportSummary } from "@/lib/environment-report";
import { jst } from "@/lib/environment-review/publication";
import { FeaturedReport } from "./FeaturedReport";
import { ReportThumbnail } from "./ReportThumbnail";

export function ReportList({ reports, member }: {
  reports: ReportSummary[];
  member?: { articleQuery: string; loadedAt: number };
}) {
  if (!reports.length) return <p className="text-muted">公開中の環境レポートはありません。</p>;
  // The published list is already ordered by publication date, newest first.
  if (!member) return <Articles reports={reports} />;
  const [latest, ...older] = reports;
  return <>
    <FeaturedReport report={latest} layout="archive" articleQuery={member.articleQuery} now={member.loadedAt} />
    {older.length > 0 && <section aria-labelledby="older-reports" className="space-y-3 pt-2">
      <h2 id="older-reports" className="text-lg font-bold">過去のレポート</h2>
      <Articles reports={older} articleQuery={member.articleQuery} />
    </section>}
  </>;
}

function Articles({ reports, articleQuery = "" }: { reports: ReportSummary[]; articleQuery?: string }) {
  const past = Boolean(articleQuery);
  const Title = past ? "h3" : "h2";
  return <ol className="grid gap-4">
    {reports.map(r => {
      const cover = reportCover(r);
      return <li key={r.slug} className={"min-w-0 rounded-md border bg-white p-4 sm:p-5" + (past ? " border-slate-200" : "")}>
        <p className={past ? "flex flex-wrap gap-x-3 gap-y-1 break-words text-xs text-muted" : "text-sm text-muted"}>
          <time dateTime={r.publishedAt}>{jst(r.publishedAt)} JST</time>
          {past ? <span>{r.environment}</span> : " ／ " + r.environment}
        </p>
        <Link prefetch={false} href={"/reports/" + r.slug + articleQuery}
          className={"mt-2 grid items-start gap-3" + (cover ? " sm:grid-cols-[12rem_minmax(0,1fr)]" : "") +
            (past && cover ? " grid-cols-[30%_minmax(0,1fr)]" : "")}>
          {cover && (past ? <ReportThumbnail cover={cover} /> :
            <Image className="h-auto w-full rounded-md" src={cover} width={1920} height={1080} alt="" unoptimized />)}
          <div className="min-w-0 space-y-2 break-words">
            <Title className={past ? "text-balance font-bold underline sm:text-lg" : "text-xl font-bold underline"}>{r.title}</Title>
            <p className={past ? "line-clamp-2 text-sm leading-6 text-slate-600 sm:line-clamp-none" : undefined}>{r.summary}</p>
          </div>
        </Link>
      </li>;
    })}
  </ol>;
}
