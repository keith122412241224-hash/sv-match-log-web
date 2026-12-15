import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { memberReportLinks, memberReportsPath } from "@/lib/member-reports";
import { listReports } from "@/lib/public-reports";
import { FeaturedReport } from "./FeaturedReport";

type Placement = "landing" | "member" | "guest";

export function LatestReport({ placement }: { placement: Placement }) {
  const compact = placement !== "landing";
  const archive = placement === "member" ? memberReportsPath : "/reports";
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

  return <FeaturedReport report={report} layout={placement === "landing" ? "landing" : "compact"}
    articleQuery={placement === "member" ? memberReportLinks().articleQuery : ""} now={Date.now()} />;
}
