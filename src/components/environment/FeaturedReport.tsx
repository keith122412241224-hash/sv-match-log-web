import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReportSummary } from "@/lib/environment-report";
import { jst } from "@/lib/environment-review/publication";
import { reportCover } from "@/lib/report-media";
import { ReportThumbnail } from "./ReportThumbnail";

const layouts = {
  compact: "grid-cols-[5.5rem_minmax(0,1fr)] gap-3 p-2 sm:grid-cols-[7rem_minmax(0,1fr)]",
  landing: "gap-3 p-3 sm:grid-cols-[14rem_minmax(0,1fr)] sm:gap-5 sm:p-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-6",
  archive: "gap-4 p-3 sm:p-5 md:grid-cols-[38%_minmax(0,1fr)] lg:gap-7",
};

export function FeaturedReport({ report, layout, articleQuery, now }: {
  report: ReportSummary;
  layout: keyof typeof layouts;
  articleQuery: string;
  now: number;
}) {
  const age = now - Date.parse(report.publishedAt);
  if (!Number.isFinite(age)) return <p className="text-sm text-muted">公開日時を確認できませんでした。</p>;
  const isNew = age >= 0 && age < 72 * 60 * 60 * 1000;
  const archive = layout === "archive";
  const compact = layout === "compact";
  const Title = archive ? "h2" : "h3";
  return (
    <Link prefetch={false} href={"/reports/" + report.slug + articleQuery}
      className={"group grid items-center rounded-lg border border-slate-200 bg-white transition-colors hover:border-emerald-700 " + layouts[layout]}>
      <ReportThumbnail cover={reportCover(report)} />
      <div className="min-w-0 break-words">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          {isNew && <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-800">NEW</span>}
          <time dateTime={report.publishedAt}>{jst(report.publishedAt)} JST</time>
          {archive && <span>{report.environment}</span>}
        </div>
        <Title className={"font-bold group-hover:underline " + (archive ? "mt-2 text-balance text-xl leading-snug lg:text-2xl" :
          compact ? "mt-1 line-clamp-2 text-sm" : "mt-1 text-lg leading-snug sm:text-xl")}>{report.title}</Title>
        {!compact && <p className={archive ? "mt-3 line-clamp-4 text-sm leading-6 text-slate-600 sm:line-clamp-none lg:text-base lg:leading-7" :
          "mt-2 line-clamp-2 text-sm leading-6 text-muted sm:line-clamp-3"}>{report.summary}</p>}
        {archive && <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-emerald-700">
          記事を読む <ArrowRight size={16} aria-hidden="true" />
        </span>}
      </div>
    </Link>
  );
}
