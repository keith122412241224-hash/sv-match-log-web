"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronDown, RefreshCw } from "lucide-react";
import { AnalysisBlock } from "@/components/analysis/AnalysisBlock";
import { PersonalReviewTimes } from "@/components/analysis/PersonalReviewTimes";
import { DeckIcon, DeckLabel } from "@/components/ClassIcon";
import type { AnalysisPageData } from "@/lib/analysis-page-data";
import { guideHref } from "@/lib/deck-guide-paths";
import { reviewRatingLabel, type PersonalReview, type PersonalReviewRow } from "@/lib/personal-review";
import { cn, formatPercent } from "@/lib/utils";

type Selection = Pick<AnalysisPageData, "matrixDecks" | "selectedMyDeckIds" | "selectedOpponentDeckIds" | "selectedMyDeckId" | "selectedEnvironmentId">;
type Deck = Selection["matrixDecks"][number];

export function PersonalMatchups({ selection }: { selection: Selection }) {
  const [review, setReview] = useState<PersonalReview | null>(null);
  const [attempt, retry] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  function refresh() {
    setRefreshing(true);
    retry(n => n + 1);
  }
  const { selectedEnvironmentId, selectedMyDeckId } = selection;
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ environment: selectedEnvironmentId });
    if (selectedMyDeckId) query.set("myDeck", selectedMyDeckId);
    fetch("/api/analysis/personal-review?" + query, { cache: "no-store", signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<PersonalReview>;
      })
      .then(data => { if (!controller.signal.aborted) setReview(data); })
      .catch(() => { if (!controller.signal.aborted) setReview({ status: "unavailable" }); })
      .finally(() => { if (!controller.signal.aborted) setRefreshing(false); });
    return () => controller.abort();
  }, [selectedEnvironmentId, selectedMyDeckId, attempt]);

  return <div id="personal-review" className="scroll-mt-44">
    <AnalysisBlock title="総合環境評価と比較">
      {!review ? <p role="status" className="min-h-96 p-4 text-sm text-muted">最新の公開評価と自分の戦績を取得中…</p>
        : review.status === "ready" ? <Comparison review={review} selection={selection} refreshing={refreshing} refresh={refresh} />
        : review.status === "unpublished" ? <p className="p-4 text-sm text-muted">この環境の総合環境評価はまだ公開されていません。</p>
        : <div role="alert" className="flex flex-wrap items-center gap-3 p-4 text-sm">
          環境評価との比較を取得できませんでした。
          <button type="button" className="min-h-11 rounded-md border border-slate-300 px-3 font-semibold" disabled={refreshing} onClick={refresh}>
            {refreshing ? "再読み込み中…" : "再読み込み"}
          </button>
        </div>}
    </AnalysisBlock>
  </div>;
}

function Comparison({ review, selection, refreshing, refresh }: {
  review: Extract<PersonalReview, { status: "ready" }>;
  selection: Selection;
  refreshing: boolean;
  refresh: () => void;
}) {
  const [chosen, choose] = useState("");
  const { matrixDecks, selectedMyDeckIds, selectedOpponentDeckIds } = selection;
  const catalog = new Map(matrixDecks.map(deck => [deck.id, deck]));
  const groups = new Map<string, { deck: Deck; rows: { row: PersonalReviewRow; opponent: Deck }[] }>();
  for (const row of review.rows) {
    const deck = catalog.get(row.myDeckId);
    const opponent = catalog.get(row.opponentDeckId);
    if (!deck || !opponent || (selectedMyDeckIds && !selectedMyDeckIds.includes(deck.id)) ||
      (selectedOpponentDeckIds && !selectedOpponentDeckIds.includes(opponent.id))) continue;
    const group = groups.get(deck.id) ?? { deck, rows: [] };
    group.rows.push({ row, opponent });
    groups.set(deck.id, group);
  }
  const options = [...groups.values()];
  const active = groups.get(chosen) ?? options[0];
  const guide = active && guideHref({ name: active.deck.name, className: active.deck.class_name });
  return <>
    <div className="grid gap-2 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {options.length > 1 ? <select aria-label="比較する使用デッキ" className="min-h-11 max-w-full rounded-md border border-slate-300 bg-white px-2 font-bold [font-family:sans-serif]"
          value={active.deck.id} onChange={event => choose(event.target.value)}>
          {options.map(({ deck }) => <option key={deck.id} value={deck.id}>{deck.name}</option>)}
        </select> : active && <div className="flex min-w-0 items-center gap-2 font-bold">
          <DeckIcon name={active.deck.name} className={active.deck.class_name} />
          <DeckLabel name={active.deck.name} className={active.deck.class_name} />
        </div>}
        {guide && <Link prefetch={false} className="inline-flex min-h-10 items-center text-sm font-semibold text-emerald-700 hover:underline" href={guide}>使用デッキの攻略を見る</Link>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <p className="text-sm font-semibold">自分の使用時のみ・全構築</p>
        <button type="button" aria-label="比較を更新" onClick={refresh} disabled={refreshing}
          className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-emerald-700 disabled:opacity-60">
          <RefreshCw className={cn("size-4", refreshing && "motion-safe:animate-spin")} aria-hidden="true" />
          {refreshing ? "更新中" : "更新"}
        </button>
      </div>
      <div aria-live="polite" aria-busy={refreshing}><PersonalReviewTimes review={review} /></div>
      <p className="text-xs leading-5 text-muted sm:text-sm">
        最新の公開評価と、環境開始から更新時点までの自分の勝率を比較します。上の条件からは環境とデッキだけを反映します。
      </p>
    </div>
    {!active ? <p className="p-4 text-sm text-muted">この期間に、選択したデッキで比較できる対戦はありません。</p>
      : <>
        <div className={cn(columns, "bg-slate-50 py-2 text-xs font-semibold text-muted sm:text-sm")}>
          <span>相手デッキ</span><span className="text-center">環境評価</span><span className="text-right">自分の勝率</span>
        </div>
        {active.rows.map(({ row, opponent }, index) =>
          <Matchup key={row.myDeckId + "/" + row.opponentDeckId} row={row} opponent={opponent} expanded={!index && row.highlight} />)}
        <p className="border-t border-slate-200 p-3 text-xs leading-5 text-muted">
          有利・微有利で10戦以上して負け越した対面を「振り返り候補」として先頭に表示します。10戦未満は参考値、評価がない対面は「－」です。
        </p>
      </>}
  </>;
}

const columns = "grid grid-cols-[minmax(0,1fr)_4.25rem_4.5rem_1rem] items-center gap-1 px-2 sm:grid-cols-[minmax(0,1fr)_8rem_8rem_1.25rem] sm:gap-3 sm:px-4";

function Matchup({ row, opponent, expanded }: { row: PersonalReviewRow; opponent: Deck; expanded: boolean }) {
  const guide = guideHref({ name: opponent.name, className: opponent.class_name });
  return <details open={expanded} className="group border-t border-slate-200 text-sm">
    <summary className={cn(columns, "min-h-16 cursor-pointer list-none py-2 hover:bg-slate-50 [&::-webkit-details-marker]:hidden")}>
      <span className="flex min-w-0 items-center gap-2">
        <span className="hidden sm:inline-flex"><DeckIcon name={opponent.name} className={opponent.class_name} /></span>
        <span className="min-w-0 font-semibold">
          <DeckLabel name={opponent.name} className={opponent.class_name} />
          {row.highlight ? <span className="mt-1 block w-fit rounded bg-amber-50 px-1 text-xs font-bold text-amber-900">振り返り候補</span>
            : row.total < 10 ? <span className="block text-xs text-muted">参考値</span> : null}
        </span>
      </span>
      <span className={cn("justify-self-center rounded-md px-1 py-1 text-xs font-bold sm:px-2 sm:text-sm",
        row.rating && row.rating > 0 ? "bg-emerald-50 text-emerald-800" : row.rating && row.rating < 0 ? "bg-red-50 text-red-700" : "bg-slate-100 text-muted")}>
        {reviewRatingLabel(row.rating)}
      </span>
      <span className="text-right tabular-nums">
        <strong className="block text-base">{formatPercent(100 * row.wins / row.total)}</strong>
        <span className="text-xs text-muted">{row.wins}勝{row.total - row.wins}敗</span>
      </span>
      <ChevronDown className="text-muted group-open:rotate-180" size={16} aria-hidden="true" />
    </summary>
    <div className="grid gap-2 bg-slate-50 px-3 py-2 sm:grid-cols-2 sm:px-4">
      {([["先攻", row.first], ["後攻", row.second]] as const).map(([label, counts]) =>
        <div key={label} className="flex items-center justify-between gap-2 text-sm tabular-nums">
          <span className="text-muted">{label}</span>
          {counts.total ? <><strong>{counts.wins}勝{counts.total - counts.wins}敗</strong>
            <span>{formatPercent(100 * counts.wins / counts.total)}</span></> : <span>対戦なし</span>}
        </div>)}
      {guide && <Link className="inline-flex min-h-10 items-center font-semibold text-emerald-700 hover:underline sm:col-span-2"
        href={guide} prefetch={false}>{opponent.name}の攻略を見る</Link>}
    </div>
  </details>;
}
