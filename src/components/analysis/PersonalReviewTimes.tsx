import type { PersonalReview } from "@/lib/personal-review";
import { formatJstDateTime } from "@/lib/utils";

type ReadyReview = Extract<PersonalReview, { status: "ready" }>;

export function PersonalReviewTimes({ review }: { review: ReadyReview }) {
  const times = [
    ["環境開始", review.periodStart, "（日本時間）"],
    ["環境評価", review.asOf, "時点"],
    ["自分の勝率", review.personalAsOf, "まで"]
  ];
  return <dl className="grid gap-0.5 text-xs leading-5 tabular-nums text-muted sm:text-sm">
    {times.map(([label, value, suffix]) => <div key={label} className="grid grid-cols-[5em_minmax(0,1fr)] gap-x-2">
      <dt className="font-semibold">{label}</dt>
      <dd><time className="inline-block whitespace-nowrap" dateTime={value}>{formatJstDateTime(value)}</time>
        <span className="whitespace-nowrap">{suffix}</span></dd>
    </div>)}
  </dl>;
}
