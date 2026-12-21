import { ChevronDown, TrendingDown, TrendingUp } from "lucide-react";
import { DeckIcon, DeckLabel } from "@/components/ClassIcon";
import { deckPortrait } from "@/lib/deck-portraits";
import { formatEnvironmentPercent } from "@/lib/environment-dashboard";
import type { PublicComparison, PublicMovement, PublicRank } from "@/lib/public-meta";
import { formatJstDateTime } from "@/lib/utils";

type Points = (number | null)[];
const panel = "min-w-0 self-start overflow-hidden rounded-xl border border-slate-200 bg-white";

function TrendLine({ values, dates }: { values: Points; dates?: string[] }) {
  const shown = values.filter((v): v is number => v !== null);
  const peak = Math.max(...shown);
  const floor = dates ? 0 : Math.min(...shown);
  const range = dates ? Math.max(20, Math.ceil(peak / 20) * 20) : Math.max(4, peak - floor);
  const x = (i: number) => dates ? 40 + i * 47 : 3 + i * 8;
  const y = (v: number) => dates ? 120 - v / range * 96 : 22 - (v - floor) / range * 17;
  const path = values.map((v, i) => v === null ? "" :
    (i === 0 || values[i - 1] === null ? "M" : "L") + x(i) + " " + y(v).toFixed(2)).join(" ");
  return (
    <svg viewBox={dates ? "0 0 344 151" : "0 0 54 27"} role={dates ? "img" : undefined} aria-hidden={!dates}
      aria-label={dates && dates.map((d, i) => d + " " + (values[i] === null ? "掲載なし" : formatEnvironmentPercent(values[i]))).join("、")}
      className={dates ? "mx-auto my-2 block w-full max-w-md text-emerald-700" : "hidden w-10 shrink-0 text-emerald-700 min-[360px]:block min-[425px]:w-12"}>
      {dates && [0, 1, 2, 3, 4].map(tick => {
        const value = tick * range / 4;
        return <g key={value}>
          <line x1="32" x2="330" y1={y(value)} y2={y(value)} stroke="rgb(var(--border))" strokeDasharray={tick ? "3 3" : undefined} />
          <text x="27" y={y(value) + 4} fontSize="11" textAnchor="end" fill="rgb(var(--text-secondary))">{value}%</text>
        </g>;
      })}
      <path d={path} fill="none" stroke="currentColor" strokeWidth={dates ? 2.5 : 2} strokeLinejoin="round" strokeLinecap="round" />
      {values.map((v, i) => <g key={i}>
        {v !== null && <circle cx={x(i)} cy={y(v)} r={dates ? 3.5 : 1.5} stroke="currentColor" strokeWidth="1.8"
          fill={dates && i !== 6 ? "rgb(var(--subtle))" : "currentColor"} />}
        {dates && <>
          <text x={x(i)} y={v === null ? 109 : y(v) - 10} textAnchor="middle" fontSize="12" fontWeight="700"
            fill={i === 6 ? "currentColor" : "rgb(var(--ink))"}>{v === null ? "―" : v.toFixed(1)}</text>
          <text x={x(i)} y="141" textAnchor="middle" fontSize="11" fill="rgb(var(--text-secondary))">{dates[i]}</text>
        </>}
      </g>)}
    </svg>
  );
}

function History({ dates, values }: { dates: string[]; values: Points }) {
  return <div className="mx-2 border-t border-slate-200 pb-3 pt-3 min-[390px]:mx-3">
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <b>遭遇率の推移</b>
      {values[0] !== null && values[6] !== null && <p className="flex items-baseline gap-1 tabular-nums">
        <span className="text-muted">{dates[0]}</span>
        <b>{formatEnvironmentPercent(values[0])}</b>
        <span aria-hidden="true">→</span>
        <span className="text-muted">{dates[6]}</span>
        <b className="text-emerald-700">{formatEnvironmentPercent(values[6])}</b>
      </p>}
    </div>
    <TrendLine values={values} dates={dates} />
    <p className="text-xs leading-relaxed text-slate-600">
      {values.includes(null) ? "「―」は掲載なし。0%とは限りません。" : "各日の同じ時刻までの最長7日間の遭遇率です。"}
    </p>
  </div>;
}

export function PublicEncounterTrends({ rows, history, periodEnd }: {
  rows: PublicRank[]; history: Points[]; periodEnd: string;
}) {
  const dates = Array.from({ length: 7 }, (_, i) =>
    formatJstDateTime(new Date(Date.parse(periodEnd) - (6 - i) * 86400000).toISOString()).slice(5, 10));
  return <section className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-1 px-3 py-4">
      <h2 className="border-l-4 border-emerald-700 pl-2 text-base font-bold min-[390px]:text-lg">遭遇率 TOP5</h2>
      <span className="text-xs text-slate-600">デッキをタップして推移を見る</span>
    </div>
    <ol>
      {rows.map(({ name, rate }, i) => <li key={i} className="border-t border-slate-200">
        <details name="public-encounter-trend" className="group open:bg-slate-50">
          <summary className="flex min-h-[3.75rem] cursor-pointer list-none items-center gap-1.5 px-2 py-2 text-xs font-bold hover:bg-slate-50 focus-visible:outline-offset-[-3px] min-[390px]:gap-2 min-[390px]:px-3 min-[375px]:text-sm [&::-webkit-details-marker]:hidden">
            <span className="w-3 shrink-0 text-center text-muted">{i + 1}</span>
            <span aria-hidden="true" className="shrink-0"><DeckIcon name={name} size={32} /></span>
            <DeckLabel name={name} className={deckPortrait(name)?.leader} />
            <span className="ml-auto" />
            <TrendLine values={history[i]} />
            <strong className="shrink-0 text-base tabular-nums group-open:text-emerald-700">{formatEnvironmentPercent(rate)}</strong>
            <ChevronDown aria-hidden="true" size={15} className="shrink-0 text-muted group-open:rotate-180 group-open:text-emerald-700" />
            <span className="sr-only">遭遇率の推移</span>
          </summary>
          <History dates={dates} values={history[i]} />
        </details>
      </li>)}
    </ol>
  </section>;
}

function Changes({ rows, increase }: { rows: PublicMovement[]; increase: boolean }) {
  const Icon = increase ? TrendingUp : TrendingDown;
  const color = increase ? "text-emerald-700" : "text-sky-800";
  return <section className={panel + " px-3"}>
    <div className="flex flex-wrap items-center justify-between gap-1 py-3">
      <h3 className="flex items-center gap-2 font-bold">
        <Icon size={20} aria-hidden="true" className={color} />{increase ? "増加 TOP3" : "減少 TOP3"}
      </h3>
      {rows.some(row => row.previousRate !== undefined) && <span className="text-xs text-muted">前回 → 今回</span>}
    </div>
    {rows.length ? <ol>{rows.map(({ name, previousRate, currentRate }, i) => (
      <li key={i} className="grid min-h-14 grid-cols-[0.75rem_1.75rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1 border-t border-slate-200 py-2 text-sm font-semibold min-[375px]:grid-cols-[0.75rem_1.75rem_minmax(0,1fr)_auto]">
        <span className="text-center text-muted">{i + 1}</span>
        <span aria-hidden="true"><DeckIcon name={name} size={28} /></span>
        <DeckLabel name={name} className={deckPortrait(name)?.leader} />
        {previousRate !== undefined && currentRate !== undefined &&
          <span className="col-start-3 flex items-center gap-1 whitespace-nowrap tabular-nums min-[375px]:col-start-4">
            <span className="sr-only">前回 </span>
            <span className="text-muted">{formatEnvironmentPercent(previousRate)}</span>
            <span aria-hidden="true" className="text-muted">→</span>
            <span className="sr-only">今回 </span>
            <strong className={color}>{formatEnvironmentPercent(currentRate)}</strong>
          </span>}
      </li>
    ))}</ol> : <p className="pb-4 text-sm text-muted">掲載条件を満たすデッキはありません。</p>}
  </section>;
}

export function PublicMovements({ comparison, start, end }: {
  comparison: PublicComparison | null; start: string; end: string;
}) {
  const short = (value: string) => formatJstDateTime(value).slice(5);
  return <section className="min-w-0 space-y-3">
    <h2 className="text-lg font-bold">前の7日間と比べた遭遇率の変化</h2>
    {comparison ? <>
      <div className="text-xs leading-5 text-slate-600 sm:text-sm">
        <p>今回　{short(start)} ～ {short(end)} JST</p>
        <p>前回　{short(comparison.previousStart)} ～ {short(start)} JST</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Changes rows={comparison.increases} increase />
        <Changes rows={comparison.decreases} increase={false} />
      </div>
    </> : <p className="text-sm leading-6 text-slate-600">比較データを集計中です。同じ環境で14日分がそろい、各7日間に30戦以上あると表示します。</p>}
  </section>;
}
