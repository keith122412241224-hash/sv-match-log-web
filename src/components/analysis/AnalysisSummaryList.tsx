"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { DeckWithClassIcon } from "@/components/ClassIcon";
import { DeckAnalysisCards } from "./DeckAnalysisCards";
import { AnalysisRateBar } from "./AnalysisRateBar";
import type { DeckAnalysisSummary } from "@/lib/analytics";
import { formatPercent } from "@/lib/utils";

export function AnalysisSummaryList({ summaries, combined, showStreak, onMatchups }: {
  summaries: DeckAnalysisSummary[]; combined: boolean; showStreak: boolean; onMatchups: (id: string) => void;
}) {
  const [mode, setMode] = useState("list");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [previous, setPrevious] = useState(summaries);
  const id = useId();
  if (previous !== summaries) {
    setPrevious(summaries);
    setExpanded(new Set([...expanded].filter(id => summaries.some(s => s.deck.id === id))));
  }
  return <>
    <div data-png-exclude>
    <div data-png-exclude className="mb-3 flex gap-2" aria-label="サマリーの表示方法">
      {[["list", "一覧表示"], ["detail", "詳細表示"]].map(([value, label]) => <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}
        className={`min-h-11 rounded border px-3 text-sm font-semibold ${mode === value ? "border-ink bg-ink text-white" : "border-slate-300 bg-white text-ink"}`}>{label}</button>)}
    </div>
    {summaries.length === 0 ? <DeckAnalysisCards summaries={summaries} showTitle={false} /> : <div className={mode === "detail" ? "grid gap-3 lg:grid-cols-2" : "grid gap-3"}>
      {summaries.map(summary => {
        const open = mode === "detail" || expanded.has(summary.deck.id);
        const detailId = `${id}-${summary.deck.id}`;
        return <div key={summary.deck.id} className="min-w-0">
          {mode === "list" && <button data-summary-row={summary.deck.id} type="button" data-png-exclude aria-expanded={open} aria-controls={detailId} onClick={() => setExpanded(current => {
            const next = new Set(current); if (next.has(summary.deck.id)) next.delete(summary.deck.id); else next.add(summary.deck.id); return next;
          })} className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-slate-200 bg-white p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-700">
            <span className="min-w-0 [&_span[title]]:shrink-0 [&_.truncate]:whitespace-normal [&_.truncate]:[overflow-wrap:anywhere]"><DeckWithClassIcon className={summary.deck.class_name} name={summary.deck.name} /></span>
            <ChevronDown aria-hidden="true" size={18} className={open ? "rotate-180" : ""} />
            <span className="col-span-2 grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 text-sm tabular-nums">
              <span>{combined ? "対象件数" : "総試合数"} {summary.total}</span><strong>{combined ? "環境勝率" : "勝率"} {formatPercent(summary.winRate)}</strong>
              <span className="col-span-2"><AnalysisRateBar rate={summary.winRate} lowSample={summary.isLowSample} /></span>
              {summary.isLowSample && <span className="text-xs text-muted">参考値</span>}
            </span>
          </button>}
          <div id={detailId} hidden={!open} className="[&>section>div]:!grid-cols-1 [&_span[title]]:shrink-0 [&_.truncate]:whitespace-normal [&_.truncate]:[overflow-wrap:anywhere]">
            {open && <>
            <DeckAnalysisCards summaries={[summary]} combined={combined} showTitle={false} recentDetails showStreak={showStreak} />
            <button data-png-exclude type="button" onClick={() => onMatchups(summary.deck.id)} className="my-2 min-h-11 rounded border border-slate-300 bg-white px-3 text-sm font-semibold text-ink">対面別勝率を見る</button>
            </>}
          </div>
        </div>;
      })}
    </div>}
    </div>
    <div hidden data-png-expand data-summary-export>
      <DeckAnalysisCards summaries={summaries} combined={combined} showTitle={false} recentDetails showStreak={showStreak} />
    </div>
  </>;
}
