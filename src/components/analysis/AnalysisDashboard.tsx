"use client";
import { canonicalDeckQuery } from "@/lib/analysis-deck-selection";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnalysisSummaryList } from "@/components/analysis/AnalysisSummaryList";
import { AnalysisBlock } from "@/components/analysis/AnalysisBlock";
import { AnalysisFilters, summarizeAnalysisFilters } from "@/components/analysis/AnalysisFilters";
import { AnalysisMatchups } from "@/components/analysis/AnalysisMatchups";
import { PersonalMatchups } from "@/components/analysis/PersonalMatchups";
import { MatchupMatrix } from "@/components/MatchupMatrix";
import { buildAnalysisFromAggregates, parseAnalysisAggregates } from "@/lib/analysis-aggregates";
import { parseRankSelection, serializeRankSelection, type RankSelection } from "@/lib/rank-selection";
import type { AnalysisPageData } from "@/lib/analysis-page-data";
import { analysisDatesFromQuery, validateAnalysisDates } from "@/lib/analysis-date-query";
import { AnalysisDateQueryError } from "@/components/analysis/AnalysisDateQueryError";
import { selectAnalysisSummaries, type AnalysisPeriod, type SummarySort } from "@/lib/analysis-presentation";

function queryKey(value: string) {
  const query = new URLSearchParams(value);
  query.sort();
  return query.toString();
}

type MatchupView = "list" | "matrix" | "review";

export function AnalysisDashboard({ initialData, initialQuery, member }: { member?: boolean; initialData: AnalysisPageData; initialQuery: string }) {
  const container = useRef<HTMLDivElement>(null), controller = useRef<AbortController | null>(null);
  const [data, setData] = useState(initialData), [pending, setPending] = useState(false), [failed, setFailed] = useState(false);
  const [invalidDateQuery, setInvalidDateQuery] = useState<string | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [summarySort, setSummarySort] = useState<SummarySort>("count");
  const [minimumCount, setMinimumCount] = useState(0);
  const [matchupRequest, setMatchupRequest] = useState<{ deckId: string } | null>(null);
  const [view, setView] = useState<MatchupView>("list");
  const [periodPreset, setPeriodPreset] = useState(new URLSearchParams(initialQuery).get('periodPreset') ?? undefined);
  const currentQuery = useRef(initialQuery), serverData = useRef(initialData);
  const load = useCallback(async (query: URLSearchParams, updateUrl: boolean) => {
    controller.current?.abort();
    const request = new AbortController(); controller.current = request;
    currentQuery.current = query.toString();
    setPending(true); setFailed(false); setInputError(null);
    const dates = validateAnalysisDates(analysisDatesFromQuery(query));
    if (!dates.ok) {
      if (updateUrl) setInputError(dates.error.message);
      else setInvalidDateQuery(query.toString());
      setPending(false); return;
    }
    try {
      const ranks = parseRankSelection(Object.fromEntries(query));
      // The preset is presentation metadata in the URL; the existing API accepts dates only.
      const apiQuery = new URLSearchParams(query); apiQuery.delete('periodPreset');
      const response = await fetch('/api/analysis?' + apiQuery, { signal: request.signal, cache: 'no-store' });
      if (!response.ok) throw new Error();
      const next = await response.json() as AnalysisPageData;
      if (serializeRankSelection(next.selectedRanks) !== serializeRankSelection(ranks)) throw new Error();
      const accepted = new URLSearchParams();
      if (next.selectedMyDeckIds) accepted.set('myDeckIds', next.selectedMyDeckIds.join(','));
      if (next.selectedOpponentDeckIds) accepted.set('opponentDeckIds', next.selectedOpponentDeckIds.join(','));
      // A restored URL can name a stopped deck absent from the previous
      // environment. Validate against the catalog for the requested scope.
      query = canonicalDeckQuery(query, next.matrixDecks);
      const expected = canonicalDeckQuery(accepted, next.matrixDecks);
      for (const key of ['myDeck', 'myDeckIds', 'opponentDeck', 'opponentDeckIds']) if (query.get(key) !== expected.get(key)) throw new Error();
      next.aggregates = parseAnalysisAggregates(next.aggregates, next.matrixDecks.map(d => d.id));
      if (!request.signal.aborted) {
        setData(next); currentQuery.current = query.toString();
        setPeriodPreset(query.get('periodPreset') ?? undefined);
        setInvalidDateQuery(null);
        if (updateUrl || new URLSearchParams(window.location.search).toString() !== query.toString()) {
          const resetReview = window.location.hash === "#personal-review" && next.winRateMode !== "direct";
          const hash = next.selectedScope === "mine" && !resetReview ? window.location.hash : "";
          window.history.replaceState(window.history.state, '', '/analysis?' + query + hash);
        }
      }
    } catch { if (!request.signal.aborted) setFailed(true); }
    finally { if (!request.signal.aborted) setPending(false); }
  }, []);
  useLayoutEffect(() => {
    let query = new URLSearchParams(window.location.search);
    let canonicalInitial: string;
    try {
      query = canonicalDeckQuery(query, initialData.matrixDecks);
      canonicalInitial = canonicalDeckQuery(new URLSearchParams(initialQuery), initialData.matrixDecks).toString();
    } catch { void load(query, false); return; }
    if (query.toString() !== new URLSearchParams(window.location.search).toString()) window.history.replaceState(window.history.state, '', '/analysis?' + query + window.location.hash);
    // A history entry changed by client Apply can retain an older RSC payload.
    // Never install that payload over the selection named by the restored URL.
    if (queryKey(canonicalInitial) !== queryKey(query.toString())) {
      if (queryKey(currentQuery.current) !== queryKey(query.toString())) void load(query, false);
      return;
    }
    if (serverData.current === initialData) { currentQuery.current = query.toString(); return; }
    serverData.current = initialData;
    controller.current?.abort();
    currentQuery.current = query.toString();
    setData(initialData); setPending(false); setFailed(false);
    setPeriodPreset(query.get('periodPreset') ?? undefined);
    setInvalidDateQuery(null);
    setInputError(null);
  }, [initialData, initialQuery, load]);
  useLayoutEffect(() => {
    // Uncontrolled selects keep their DOM/focus, but must follow accepted navigation data.
    const values = { environment: data.selectedEnvironmentId, scope: data.selectedScope,
      winRateMode: data.winRateMode, myDeck: data.selectedMyDeckId, opponentDeck: data.selectedOpponentDeckId,
      result: data.selectedResult, turnOrder: data.selectedTurnOrder };
    for (const [name, value] of Object.entries(values)) {
      const control = container.current?.querySelector('form')?.elements.namedItem(name);
      if (control instanceof HTMLSelectElement) control.value = value;
    }
  }, [data]);
  useEffect(() => {
    const restore = () => {
      const query = new URLSearchParams(window.location.search);
      if (query.toString() !== currentQuery.current) void load(query, false);
    };
    window.addEventListener('popstate', restore);
    return () => { window.removeEventListener('popstate', restore); controller.current?.abort(); };
  }, [load]);
  function applyRanks(ranks: RankSelection) {
    const form = container.current?.querySelector('form');
    if (pending || !form || !form.reportValidity()) return;
    const query = new URLSearchParams();
    new FormData(form).forEach((value, key) => { if (typeof value === 'string') query.set(key, value); });
    query.delete('rank'); query.set('ranks', serializeRankSelection(ranks));
    void load(query, true);
  }
  function applyForm(form: HTMLFormElement) {
    if (pending || !form.reportValidity()) return;
    const query = new URLSearchParams();
    new FormData(form).forEach((value, key) => { if (typeof value === 'string') query.set(key, value); });
    void load(query, true);
  }
  function applyPeriod(period: AnalysisPeriod, dates: { playedFrom: string; playedTo: string }) {
    const form = container.current?.querySelector('form');
    if (pending || !form) return;
    const query = new URLSearchParams();
    new FormData(form).forEach((value, key) => { if (typeof value === 'string') query.set(key, value); });
    query.delete('playedFrom'); query.delete('playedTo'); query.delete('periodPreset');
    if (period !== 'all') {
      query.set('playedFrom', dates.playedFrom); query.set('playedTo', dates.playedTo); query.set('periodPreset', period);
    }
    void load(query, true);
  }
  const { environments, isAdmin, selectedRanks, selectedScope, winRateMode, selectedEnvironmentId, decks, archetypes, selectedEnvironmentName, matrixDecks, selectedMyDeckId, selectedOpponentDeckId, selectedTurnOrder, selectedResult, selectedPlayedFrom, selectedPlayedTo, aggregates } = data;
  const { registeredMatches, matrix, summaries } = useMemo(() => buildAnalysisFromAggregates(aggregates, decks, archetypes), [aggregates, decks, archetypes]);
  const omitted = useMemo(() => {
    const summary = summaries.reduce((sum, row) => sum + row.total, 0);
    const matchups = matrix.reduce((sum, row) => row.cells.reduce((n, cell) => n + cell.total, sum), 0);
    return { summary: aggregates.perspectives - summary, matchups: aggregates.perspectives - matchups };
  }, [aggregates.perspectives, matrix, summaries]);
  const visibleSummaries = useMemo(() => selectAnalysisSummaries(summaries, summarySort, minimumCount), [summaries, summarySort, minimumCount]);
  const buildStats = selectedScope === "mine" && winRateMode === "direct" ? data.buildStats : undefined;
  const selectedDeck = matrixDecks.find(deck => deck.id === selectedMyDeckId);
  const canReview = !!member && selectedScope === "mine" && winRateMode === "direct" && !!selectedEnvironmentId && archetypes.length > 0;
  const showMatrix = selectedScope === "mine" && view === "matrix";
  const showReview = canReview && view === "review";
  useEffect(() => {
    const restoreView = () => {
      const hash = window.location.hash;
      setView(canReview && hash === "#personal-review" ? "review"
        : selectedScope === "mine" && hash === "#personal-matrix" ? "matrix" : "list");
    };
    restoreView();
    window.addEventListener("hashchange", restoreView);
    return () => window.removeEventListener("hashchange", restoreView);
  }, [selectedScope, canReview, initialQuery]);
  useEffect(() => {
    if (showMatrix || showReview) document.getElementById("personal-matrix")?.scrollIntoView({ block: "start" });
  }, [showMatrix, showReview]);
  function selectView(next: MatchupView) {
    if (view === next) return;
    setView(next);
    const hash = next === "list" ? "" : "#personal-" + next;
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search + hash);
  }
  const filterValues = {
    environmentId: selectedEnvironmentId,
    myDeckIds: data.selectedMyDeckIds,
    opponentDeckIds: data.selectedOpponentDeckIds,
    myDeckId: selectedMyDeckId,
    opponentDeckId: selectedOpponentDeckId,
    turnOrder: selectedTurnOrder,
    result: selectedResult,
    playedFrom: selectedPlayedFrom,
    playedTo: selectedPlayedTo,
    scope: selectedScope,
    winRateMode,
    rankSelection: selectedRanks
  };
  const filters = summarizeAnalysisFilters(filterValues, matrixDecks, environments);
  if (invalidDateQuery !== null) return <AnalysisDateQueryError key={invalidDateQuery} query={invalidDateQuery} />;
  return (
      <div ref={container} className="grid gap-6">
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-bold text-ink">戦績分析</h1>
            {selectedScope === "mine" && <div className="flex flex-wrap gap-x-4 text-sm font-semibold text-emerald-700 underline-offset-2">
              {canReview && <a className="inline-flex min-h-10 items-center underline" href="#personal-review">総合環境評価と比較</a>}
              <a className="inline-flex min-h-10 items-center underline" href="#personal-matrix">自分の対面勝率表を見る</a>
            </div>}
          </div>
          <p className="mt-1 break-words text-sm text-muted [overflow-wrap:anywhere]">
            {selectedEnvironmentName ? `${selectedEnvironmentName} の戦績を分析しています。` : "環境を作成すると戦績を分析できます。"}
          </p>
        </section>

        <AnalysisFilters
          decks={matrixDecks}
          environments={environments}
          canUseAllUsers={isAdmin}
          pending={pending}
          selectionRevision={data}
          onRankApply={applyRanks}
          onPeriodApply={applyPeriod}
          onApply={applyForm}
          periodPreset={periodPreset}
          values={filterValues}
        />

        {pending && <p role="status" className="text-sm text-muted">分析条件を適用中…</p>}
        {inputError && <p role="alert" className="text-sm text-red-700">{inputError} 表示中の集計は前回の条件です。</p>}
        {failed && <div role="alert" className="text-sm text-red-700">
          <p>分析データを取得できませんでした。表示中の集計は前回の条件です。</p>
          <button type="button" className="mt-2 min-h-11 rounded-md border border-slate-300 bg-white px-4 font-bold text-ink"
            onClick={() => void load(new URLSearchParams(currentQuery.current), true)}>同じ条件で再試行</button>
        </div>}
        <p className="text-sm text-muted">
          勝率集計: {winRateMode === "combined" ? "対戦相手反転込み" : "使用者側のみ"} / 対象登録戦績: {registeredMatches}件。
          {winRateMode === "combined" ? "デッキ・先後・勝敗の条件は集計する側の視点に適用します。各デッキの対象件数は視点数で、同デッキ対戦は両側を含みます。" : ""}
        </p>
        {(omitted.summary > 0 || omitted.matchups > 0) && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          旧分類などで標準デッキを特定できない戦績も総数に含みます。
          {winRateMode === "combined" && `反転込みの全${aggregates.perspectives}件のうち、`}
          {omitted.summary > 0 && `サマリーでは${omitted.summary}件`}
          {omitted.summary > 0 && omitted.matchups > 0 && "、"}
          {omitted.matchups > 0 && `対面別の内訳では${omitted.matchups}件`}を表示できません。
        </p>}
        <AnalysisBlock title={winRateMode === "combined" ? "デッキ別サマリー（反転込み）" : "使用デッキ別サマリー"}>
          <div className="flex flex-wrap items-center gap-3 px-4 pt-4 text-sm">
            <label className="grid gap-1 font-semibold">並び順
              <select aria-label="並び順" className="min-h-10 max-w-full rounded border border-slate-300 bg-white px-3" value={summarySort} onChange={e => setSummarySort(e.target.value as SummarySort)}>
                <option value="count">{winRateMode === "combined" ? "対象件数が多い順" : "試合数が多い順"}</option><option value="win-desc">勝率が高い順</option><option value="win-asc">勝率が低い順</option><option value="class">クラス順</option>
              </select>
            </label>
            <fieldset className="min-w-0"><legend className="mb-1 font-semibold">対象</legend><div className="flex flex-wrap gap-2">
              {[0, 10].map(n => <button key={n} type="button" aria-pressed={minimumCount === n} onClick={() => setMinimumCount(n)}
                className={`min-h-10 rounded border px-3 font-semibold ${minimumCount === n ? 'border-ink bg-ink text-white' : 'border-slate-300 bg-white text-ink'}`}>
                {n === 0 ? '全件表示' : winRateMode === 'combined' ? '10件以上のみ' : '10戦以上のみ'}
              </button>)}
            </div></fieldset>
          </div>
          <div className="p-4">
            {buildStats === null && <p role="status" className="mb-2 text-sm text-amber-900">構築別戦績を取得できませんでした。デッキの合計は確認できます。</p>}
            {minimumCount > 0 && visibleSummaries.length === 0 ? <p className="text-sm text-muted">{winRateMode === "combined" ? "対象件数が10件" : "10戦"}以上のデッキはありません。</p>
              : <AnalysisSummaryList buildStats={buildStats} selectedDeck={selectedDeck} onMatchups={deckId => { selectView("list"); setMatchupRequest({ deckId }); }} summaries={visibleSummaries} combined={winRateMode === "combined"} showStreak={selectedScope === "mine" && winRateMode === "direct"} />}
          </div>
        </AnalysisBlock>

        <section className="min-w-0 scroll-mt-44 space-y-3" id="personal-matrix">
          {selectedScope === "mine" && <div role="group" aria-label="自分の対面分析の表示形式"
            className={`grid gap-1 rounded-lg bg-slate-100 p-1 text-xs font-semibold sm:text-sm ${canReview ? "grid-cols-3 sm:max-w-lg" : "grid-cols-2 sm:max-w-sm"}`}>
            {([["デッキ別", "list"], ["対面勝率表", "matrix"], ["環境と比較", "review"]] as const).map(([label, mode]) =>
              (mode !== "review" || canReview) && <button key={mode} type="button" aria-pressed={view === mode}
                className="min-h-11 rounded-md px-1 text-muted aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-sm"
                onClick={() => selectView(mode)}>{label}</button>)}
          </div>}
          <div hidden={showMatrix || showReview}>
            <AnalysisMatchups reveal={matchupRequest} matrix={matrix} decks={matrixDecks} selectedDeckId={selectedMyDeckId} combined={winRateMode === "combined"} />
          </div>
          {showReview && <PersonalMatchups key={selectedEnvironmentId + "/" + selectedMyDeckId} selection={data} />}
          {showMatrix && <MatchupMatrix rows={matrix} opponentDecks={matrixDecks} analysisMode={winRateMode}
            title="自分の対面勝率表" environmentName={selectedEnvironmentName}
            populationLabel={[
              winRateMode === "combined" ? "対戦相手反転込み（件数は視点数）" : filters.mode, filters.ranks, filters.period,
              filters.turn, filters.result, filters.myDeck !== "すべて" && `使用 ${filters.myDeck}`,
              filters.opponentDeck !== "すべて" && `相手 ${filters.opponentDeck}`
            ].filter(Boolean).join(" ／ ")} />}
        </section>
      </div>
  );
}
