"use client";

import { useState } from "react";
import { DeckIcon, DeckLabel } from "@/components/ClassIcon";
import { type HomePeriodsData, streakLabel } from "@/lib/home-periods";
import { cn, formatJstDateTime, formatPercent } from "@/lib/utils";

const ranges = [
  ["today", "今日"],
  ["recent", "直近20戦"],
  ["environment", "環境全体"]
] as const;

function Summary({ period }: { period: HomePeriodsData["recent"] }) {
  const { total, wins, turns, results, opponents } = period;
  const stats = [
    ["勝率", period.winRate, { total, wins }],
    ["先攻勝率", period.firstWinRate, turns?.first],
    ["後攻勝率", period.secondWinRate, turns?.second]
  ] as const;
  const streak = streakLabel(results);
  return <>
    <dl className="grid grid-cols-3 divide-x divide-slate-200 text-center tabular-nums">
      {stats.map(([label, rate, count], index) => <div key={label} className="px-1">
        <dt className="text-xs font-semibold text-muted sm:text-sm">{label}</dt>
        <dd className={cn("my-1 text-lg font-bold leading-7 sm:text-2xl", !index && "text-emerald-700")}>
          {formatPercent(rate)}
        </dd>
        {count && <dd className="flex flex-wrap justify-center gap-x-1 text-xs text-muted sm:text-sm">
          <span>{count.wins}勝</span><span>{count.total - count.wins}敗</span>
        </dd>}
      </div>)}
    </dl>
    {!!results.length && <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-xs text-muted">
        <span>直近{results.length}戦　古い順 →</span>
        {streak && <span className={cn("font-bold", results[0] === "win" ? "text-emerald-700" : "text-red-700")}>
          {streak}
        </span>}
      </div>
      <ol className="grid grid-cols-10 gap-1" aria-label="勝敗履歴（古い順）">
        {results.slice().reverse().map((result, i) => <li key={i} className={cn("rounded py-1 text-center text-xs font-bold",
          result === "win" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600")}>
          {result === "win" ? "勝" : "敗"}
        </li>)}
      </ol>
    </div>}
    {opponents === null ? <p className="text-xs text-muted">相手デッキの内訳を取得できませんでした。</p>
      : opponents.length > 0 && <div className="border-t border-slate-200 pt-3">
        <h3 className="mb-2 text-xs font-semibold text-muted">よく当たる相手</h3>
        <ol className="grid grid-cols-3 gap-2">
          {opponents.map(({ name, class_name, count }, index) => <li key={index} className="text-center">
            <div className="flex items-center justify-center gap-1.5 text-sm font-bold">
              <DeckIcon name={name} className={class_name} size={22} />{count}戦
            </div>
            <div className="mt-1 text-xs font-semibold sm:text-sm">
              <DeckLabel name={name} className={class_name} />
            </div>
          </li>)}
        </ol>
      </div>}
  </>;
}

export function HomePeriods({ periods }: { periods: HomePeriodsData }) {
  const [selected, setSelected] = useState<typeof ranges[number][0]>(periods.today?.total ? "today" : "recent");
  const period = periods[selected];
  const limited = periods.recent.total < Math.min(periods.environment.total, 20);
  const today = formatJstDateTime(periods.dayStart).slice(5, 10);
  return <section className="rounded-xl border border-slate-200 bg-white p-3 text-ink sm:p-4" aria-label="自分の戦績">
    <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="戦績の期間">
      {ranges.map(([id, label]) => <button type="button" key={id} aria-pressed={id === selected}
        className="min-h-11 rounded-md px-1 text-sm font-semibold text-muted focus-visible:outline-emerald-700 aria-pressed:bg-white aria-pressed:text-emerald-700 aria-pressed:shadow-sm"
        onClick={() => setSelected(id)}>
        {id === "recent" && limited && periods.recent.total ? `直近${periods.recent.total}戦` : label}
      </button>)}
    </div>
    <div aria-live="polite" className="mt-3 grid gap-3">
      <h2 className="text-sm font-semibold">
        {selected === "today" ? `${today}（日本時間）` : selected === "recent" ? "直近の戦績" : "この環境の戦績"}
        {period && <span className="ml-2">{period.total}戦</span>}
      </h2>
      {!period || (limited && selected === "recent" && !period.total)
        ? <p className="text-sm text-muted">この期間の戦績を取得できませんでした。</p>
        : period.total === 0
          ? <p className="text-sm text-muted">{selected === "today" ? "今日の戦績はまだありません。" : "この環境の戦績はまだありません。"}</p>
          : <Summary period={period} />}
    </div>
  </section>;
}
