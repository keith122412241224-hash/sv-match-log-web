import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { jst } from "@/lib/environment-review/publication";
import { listReports } from "@/lib/public-reports";
import { reportCover } from "@/lib/report-media";
import { ReportThumbnail } from "./ReportThumbnail";

type Placement = "landing" | "member" | "guest";

export function LatestReport({ placement }: { placement: Placement }) {
  const compact = placement !== "landing";
  const archive = placement === "member" ? "/environment?tab=reports" : "/reports";
  return (
    <section aria-labelledby="latest-report" className={compact ? "min-w-0" : "mx-auto max-w-6xl px-4 pb-8"}>
      <div className="flex items-center justify-between gap-2">
        <h2 id="latest-report" className={compact ? "text-sm font-bold" : "text-lg font-bold sm:text-xl"}>
          最新の環境レポート
        </h2>
        <Link prefetch={false} href={archive} aria-label="環境レポート一覧を見る"
          className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-bold text-emerald-700 hover:underline">
          一覧を見る <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <Suspense fallback={<div role="status" className={compact ? "min-h-20" : "min-h-60 sm:min-h-44"}>
        <span className="text-sm text-muted">環境レポートを読み込み中…</span>
      </div>}>
        <LatestArticle placement={placement} />
      </Suspense>
    </section>
  );
}

async function LatestArticle({ placement }: { placement: Placement }) {
  // Use the same published editions and ordering as /reports. Do not cache withdrawn articles.
  const reports = await listReports().catch(() => null);
  if (!reports) return <p className="text-sm text-muted">最新の環境レポートを取得できませんでした。</p>;
  const [report] = reports;
  if (!report) return <p className="text-sm text-muted">公開中の環境レポートはありません。</p>;

  const compact = placement !== "landing";
  const age = Date.now() - Date.parse(report.publishedAt);
  if (!Number.isFinite(age)) return <p className="text-sm text-muted">公開日時を確認できませんでした。</p>;
  const isNew = age >= 0 && age < 72 * 60 * 60 * 1000;
  const query = placement === "member" ? "?tab=reports" : "";
  return (
    <Link prefetch={false} href={"/reports/" + report.slug + query}
      className={"group grid items-center rounded-lg border border-slate-200 bg-white transition-colors hover:border-emerald-700 " +
        (compact ? "grid-cols-[5.5rem_minmax(0,1fr)] gap-3 p-2 sm:grid-cols-[7rem_minmax(0,1fr)]" :
          "gap-3 p-3 sm:grid-cols-[14rem_minmax(0,1fr)] sm:gap-5 sm:p-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-6")}>
      <ReportThumbnail cover={reportCover(report)} />
      <div className="min-w-0 break-words">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          {isNew && <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-800">NEW</span>}
          <time dateTime={report.publishedAt}>{jst(report.publishedAt)} JST</time>
        </div>
        <h3 className={"mt-1 font-bold group-hover:underline " +
          (compact ? "line-clamp-2 text-sm" : "text-lg leading-snug sm:text-xl")}>{report.title}</h3>
        {!compact && <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted sm:line-clamp-3">{report.summary}</p>}
      </div>
    </Link>
  );
}
