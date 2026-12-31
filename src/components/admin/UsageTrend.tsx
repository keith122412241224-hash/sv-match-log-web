"use client";

import { useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { UsageDay } from "@/lib/admin-usage";

const options = { users: "登録者", matches: "登録件数", first: "初回" } as const;
type Metric = keyof typeof options;
const shortDate = (date: string) => date.slice(5).replace("-", "/");
const number = (n: number) => n.toLocaleString("ja-JP");

export function UsageTrend({ daily }: { daily: UsageDay[] }) {
  const [metric, setMetric] = useState<Metric>("users");
  const [index, setIndex] = useState(daily.length - 1);
  const selected = daily[index];
  const last = daily.length - 1;
  const peak = Math.max(...daily.map(row => row[metric]));
  const scale = Math.max(2, Math.ceil(peak / 2) * 2);
  const stepButton = "grid size-10 shrink-0 place-items-center rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-35";
  const label = shortDate(selected.date) + "　" + number(selected[metric]) + (metric === "matches" ? "件" : "人");

  return <section aria-label="日別推移" className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-bold">日別推移</h2>
      <div className="flex rounded-lg bg-slate-50 p-1">
        {(Object.keys(options) as Metric[]).map(key => <button key={key} type="button"
          className="min-h-9 rounded-md px-2 text-xs font-semibold text-muted aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-sm sm:px-3 sm:text-sm"
          aria-pressed={metric === key} onClick={() => setMetric(key)}>{options[key]}</button>)}
      </div>
    </div>
    <div className="mt-5 flex items-end justify-between gap-2 text-sm">
      <span className="text-muted">{options[metric]}（{metric === "matches" ? "件" : "人"}）</span>
      <span className="text-xs text-muted">最多 {number(peak)}{metric === "matches" ? "件" : "人"}</span>
    </div>
    <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1 text-xs tabular-nums text-muted">
      <div aria-hidden="true" className="flex flex-col justify-between text-right leading-none">
        <span className="-translate-y-1/2">{number(scale)}</span><span>{number(scale / 2)}</span><span className="translate-y-1/2">0</span>
      </div>
      <div className="relative h-36 border-y border-slate-200 sm:h-44">
        <div aria-hidden="true" className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-200" />
        <div aria-hidden="true" className="absolute inset-0 flex items-end">
          {daily.map((row, i) => <div key={row.date} className={"flex h-full min-w-0 flex-1 items-end justify-center " + (i === index ? "bg-emerald-50" : "")}>
            <div style={{ height: (row[metric] * 100 / scale) + "%", minHeight: row[metric] ? 2 : 0 }}
              className={"w-[76%] max-w-10 rounded-t-sm " + (i === index ? "bg-emerald-600" : "bg-sky-600/70")} />
          </div>)}
        </div>
        <input type="range" min="0" max={last} value={index} aria-label="日別推移の日付" aria-valuetext={label}
          onChange={event => setIndex(Number(event.target.value))}
          onPointerMove={event => {
            if (event.pointerType !== "mouse") return;
            const rect = event.currentTarget.getBoundingClientRect();
            setIndex(Math.max(0, Math.min(last, Math.floor((event.clientX - rect.left) * daily.length / rect.width))));
          }}
          className="absolute inset-0 m-0 h-full w-full cursor-crosshair opacity-0 peer" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-600" />
      </div>
      <div aria-hidden="true" className="col-start-2 mt-1 flex justify-between">
        {[0, Math.floor(last / 2), last].map(i => <span key={i}>{shortDate(daily[i].date)}</span>)}
      </div>
    </div>
    <div className="mt-3 flex items-center justify-between gap-1 rounded-lg bg-slate-50 p-1">
      <button type="button" aria-label="前日" className={stepButton} disabled={!index} onClick={() => setIndex(index - 1)}><ChevronLeft size={17} /></button>
      <p className="text-center text-sm font-bold tabular-nums">{label}</p>
      <button type="button" aria-label="翌日" className={stepButton} disabled={index === last} onClick={() => setIndex(index + 1)}><ChevronRight size={17} /></button>
    </div>
    <details className="group mt-2">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-semibold text-emerald-800">
        日別の数値を見る<ChevronDown size={17} className="group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
        <table aria-label="戦績登録の日別集計" className="w-full text-right text-xs tabular-nums sm:text-sm">
          <thead className="sticky top-0 bg-slate-50"><tr>{["日付", "登録者", "初回", "件数"].map(title =>
            <th key={title} scope="col" className="px-2 py-2 first:text-left">{title}</th>)}</tr></thead>
          <tbody>{[...daily].reverse().map(row => <tr key={row.date} className="border-t border-slate-100">
            <th scope="row" className="p-2 text-left font-medium"><time dateTime={row.date}>{shortDate(row.date)}</time></th>
            <td className="p-2">{number(row.users)}</td><td className="p-2">{number(row.first)}</td><td className="p-2">{number(row.matches)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>
  </section>;
}
