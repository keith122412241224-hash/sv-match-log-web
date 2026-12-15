import Image from "next/image";
import { articleImageUrl } from "@/lib/editorial-article";
import { deckComparison } from "@/lib/deck-comparison";
import Link from "next/link";
import type { ReportSummary } from "@/lib/environment-report";
import { jst } from "@/lib/environment-review/publication";

export function ReportList({ reports, articleQuery = "" }: { reports: ReportSummary[]; articleQuery?: string }) {
  const entries = reports.map(r => <li key={r.slug} className="min-w-0 space-y-2 rounded-md border bg-white p-5">
    <p className="text-sm text-muted"><time dateTime={r.publishedAt}>{jst(r.publishedAt)} JST</time> ／ {r.environment}</p>
    <div className={r.cover ? "grid items-start gap-3 sm:grid-cols-[12rem_1fr]" : ""}>
      {r.cover && <Link href={"/reports/" + r.slug + articleQuery} prefetch={false} tabIndex={-1} aria-hidden="true">
        <Image className="aspect-video h-auto w-full rounded-md object-contain" src={articleImageUrl(r.cover)} width={1920} height={1080} alt="" unoptimized />
      </Link>}
      <div className="min-w-0 space-y-2 break-words">
        <h2 className="text-xl font-bold"><Link prefetch={false} className="underline" href={"/reports/"+r.slug+articleQuery}>{r.title}</Link></h2>
        <p>{r.summary}</p>
      </div>
    </div>
  </li>);

  // Keep the editorial feature separate from the approved weekly reports.
  const { path, title, summary, date, cover } = deckComparison;
  const firstOlder = reports.findIndex(r => Date.parse(r.publishedAt) < Date.parse(date + "T00:00:00+09:00"));
  entries.splice(firstOlder < 0 ? entries.length : firstOlder, 0,
    <li key={path} className="min-w-0 rounded-md border bg-white p-5">
      <p className="text-sm text-muted"><time dateTime={date}>2026/12/15</time> ／ 動画解説・特別編</p>
      <Link prefetch={false} href={path + articleQuery} className="mt-2 grid items-start gap-3 sm:grid-cols-[12rem_1fr]">
        <Image className="h-auto w-full rounded-md" src={cover} width={1920} height={1080} alt="" unoptimized />
        <div className="min-w-0 space-y-2 break-words">
          <h2 className="text-xl font-bold underline">{title}</h2>
          <p>{summary}</p>
        </div>
      </Link>
    </li>
  );
  return <ol className="grid gap-4">{entries}</ol>;
}
