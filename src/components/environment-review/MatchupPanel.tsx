"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MatchupMatrix } from "@/components/MatchupMatrix";
import { RankMultiSelect } from "@/components/RankMultiSelect";
import { jst } from "@/lib/environment-review/publication";
import type { buildEnvironmentMatrix } from "@/lib/environment-matrix";
import { getRankSelectionLabel, serializeRankSelection, type RankSelection } from "@/lib/rank-selection";

export type MatchupSelection = {
  environment: string;
  ranks: RankSelection;
  onRanks: (ranks: RankSelection) => void;
};

type Results = {
  environment: string; name: string; ranks: string; retrievedAt: string;
  rows: ReturnType<typeof buildEnvironmentMatrix>;
};

function MeasuredResults({ environment, ranks }: Pick<MatchupSelection, "environment" | "ranks">) {
  const [result, setResult] = useState<Results | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const selection = serializeRankSelection(ranks);
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      const query = new URLSearchParams({ environment, ranks: selection });
      const response = await fetch(`/api/environment/matrix?${query}`, { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error();
      const data: Results = await response.json();
      if (data.environment !== environment || data.ranks !== selection || !Array.isArray(data.rows) ||
          !Number.isFinite(Date.parse(data.retrievedAt))) throw new Error();
      if (!controller.signal.aborted) setResult(data);
    }
    void read().catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [environment, selection, attempt]);
  if (failed) return <div role="alert" className="text-sm">実測勝率を取得できませんでした。
    <button className="min-h-11 px-3 underline" type="button" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>再試行</button>
  </div>;
  if (!result) return <p role="status" className="text-sm text-muted">実測勝率を集計中…</p>;
  if (!result.rows.length) return <p className="text-sm text-muted">表示できるデッキがありません。</p>;
  return <MatchupMatrix environmentMode title="対面別の実測勝率" rows={result.rows}
    opponentDecks={result.rows.map(row => row.myDeck)} environmentName={result.name}
    populationLabel={`環境全期間 ／ ランク：${getRankSelectionLabel(ranks)}`}
    createdAtLabel={`${jst(result.retrievedAt)} JST`} />;
}

export function MatchupPanel({ environment, ranks, onRanks, children }: MatchupSelection & { children: ReactNode }) {
  const panel = useRef<HTMLElement>(null);
  const [measured, setMeasured] = useState(false);
  useEffect(() => {
    function followLink() {
      const hash = window.location.hash;
      setMeasured(hash === "#measured-matrix");
      if (hash === "#measured-matrix" || hash === "#review-matrix") panel.current?.scrollIntoView();
    }
    followLink();
    window.addEventListener("hashchange", followLink);
    return () => window.removeEventListener("hashchange", followLink);
  }, []);
  function select(next: boolean) {
    const url = new URL(window.location.href);
    url.hash = next ? "measured-matrix" : "review-matrix";
    window.history.replaceState(window.history.state, "", url);
    setMeasured(next);
  }
  return <section ref={panel} id="review-matrix" className="min-w-0 scroll-mt-44 space-y-4 rounded-md border border-slate-200 bg-white p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-lg font-bold">対面相性表</h3>
      <div role="group" aria-label="対面相性表の表示" className="grid w-full grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-sm font-semibold sm:w-72">
        {([["総合評価", false], ["実測勝率", true]] as const).map(([label, value]) =>
          <button type="button" key={label} aria-pressed={measured === value} onClick={() => select(value)}
            className="min-h-11 rounded-md px-2 text-muted aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-sm">{label}</button>)}
      </div>
    </div>
    {measured ? <>
      <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_16rem]">
        <p className="text-sm leading-6 text-muted">選択したランクの遭遇率順です。縦が使用デッキ、横が対面です。</p>
        <RankMultiSelect value={ranks} onApply={onRanks} />
      </div>
      <MeasuredResults key={environment + serializeRankSelection(ranks)} environment={environment} ranks={ranks} />
    </> : children}
  </section>;
}
