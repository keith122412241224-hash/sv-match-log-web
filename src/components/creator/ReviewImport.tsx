"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ListPlus, X } from "lucide-react";
import { classIconSrc, isShadowverseClass } from "@/components/ClassIcon";
import { useDeckDialog } from "@/components/DeckSelectDialog";
import { reviewLinks } from "@/lib/creator/review-graph";
import { formatJstDateTime, formatPercent } from "@/lib/utils";
import {
  createReviewDraft, selectedDecks, type ReviewOptions, type ReviewResult, type ReviewSource
} from "@/lib/creator/review-import";

type Props = {
  kind: "tier" | "correlation";
  busy: boolean;
  initialReview?: string;
  onCreate: (result: ReviewResult) => boolean;
};
type Deck = ReviewSource["decks"][number];
const filters: [ReviewOptions["filter"], string][] = [
  ["5", "上位5"], ["8", "上位8"], ["10", "上位10"], ["topTiers", "Tier 1〜2"], ["all", "すべて"], ["custom", "個別選択"]
];
const button = "inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50";

function Portrait({ deck }: { deck: Deck }) {
  const leader = deck.className ?? "";
  const src = deck.card ? `/deck-icons/${deck.card}.webp` : isShadowverseClass(leader) ? classIconSrc(leader) : null;
  return src
    ? <img src={src} width={32} height={32} className="size-8 shrink-0 rounded-lg" alt={deck.name} />
    : <span role="img" className="grid size-8 shrink-0 place-items-center rounded-lg bg-amber-50 font-semibold text-amber-900" aria-label={deck.name}>?</span>;
}

function TierPreview({ decks }: { decks: Deck[] }) {
  return <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
    {[1, 2, 3, 4, 5].map(tier => {
      const group = decks.filter(d => (d.tier ?? 5) === tier);
      return <div key={tier} className="flex items-stretch gap-2">
        <span className="grid w-16 shrink-0 place-items-center bg-slate-50 py-3 font-bold sm:w-20">Tier {tier}</span>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 pr-2">
          {group.map(deck => <span key={deck.deckId} className="inline-flex items-center gap-1.5">
            <Portrait deck={deck} /><span aria-hidden="true">{deck.name}</span>
            {deck.tier === null && <small className="text-amber-800">保留</small>}
          </span>)}
          {!group.length && <span className="text-slate-600">該当なし</span>}
        </div>
      </div>;
    })}
  </div>;
}

function GraphOptions({ decks, options, checked, change }: {
  decks: Deck[]; options: ReviewOptions; checked: Set<string>; change: (next: ReviewOptions) => void;
}) {
  function toggle(deckId: string) {
    const next = new Set(checked);
    if (next.has(deckId)) next.delete(deckId);
    else next.add(deckId);
    change({ ...options, filter: "custom", selected: [...next] });
  }
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 font-bold">対象デッキを選択<span className="ml-2 text-xs font-normal text-slate-600">遭遇率順</span></legend>
      <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">
        {filters.map(([key, label]) => <button type="button" key={key} aria-pressed={options.filter === key}
          className={button + " px-1 aria-pressed:border-emerald-700 aria-pressed:bg-emerald-50 aria-pressed:text-emerald-800"}
          onClick={() => change({ ...options, filter: key, selected: [...checked] })}>{label}</button>)}
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
        <input type="checkbox" className="size-4 shrink-0 accent-emerald-700" checked={options.strongOnly}
          onChange={event => change({ ...options, strongOnly: event.target.checked })} />「かなり有利」の矢印のみ表示
      </label>
      <p className="text-xs leading-relaxed text-slate-600">太線は「かなり有利」、細線は「やや有利」です。五分・評価保留は省きます。勝率・対戦数は確定時点の実績を矢印の起点から表示します。</p>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="text-xs text-slate-600">チェックで個別に変更できます。</span>
        <button type="button" className="min-h-10 px-2 font-semibold text-emerald-800 underline underline-offset-4"
          onClick={() => change({ ...options, filter: "custom", selected: [] })}>選択を解除</button>
      </div>
      <div className="grid gap-1.5 min-[520px]:grid-cols-2 md:grid-cols-3">
        {decks.map(deck => <label key={deck.deckId}
          className={"flex cursor-pointer items-center gap-2 rounded-lg border p-2 " + (checked.has(deck.deckId)
            ? "border-emerald-300 bg-emerald-50" : "border-slate-200 hover:bg-slate-50")}>
          <input type="checkbox" aria-label={deck.name} className="size-4 shrink-0 accent-emerald-700"
            checked={checked.has(deck.deckId)} onChange={() => toggle(deck.deckId)} />
          <Portrait deck={deck} />
          <span className="grid gap-0.5">
            <span className="text-[13px] font-semibold">{deck.name}</span>
            <span className="text-xs tabular-nums text-slate-600">{deck.tier == null ? "評価保留" : "Tier " + deck.tier}　{formatPercent(deck.encounterRate)}</span>
          </span>
        </label>)}
      </div>
    </fieldset>
  );
}

function ReviewContents({ kind, busy, initialReview, onCreate, close }: Props & { close: () => void }) {
  const graph = kind === "correlation";
  const [options, setOptions] = useState<ReviewOptions>({ filter: graph ? "8" : "all", strongOnly: false, selected: [] });
  const [source, setSource] = useState<ReviewSource>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const fallback = "確定版を読み込めませんでした。通信状況とログイン状態を確認してください。";
    async function load() {
      try {
        const response = await fetch("/admin/creator/review", { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) setError(typeof data?.error === "string" && data.error ? data.error : fallback);
        else if (initialReview && initialReview !== "1" && data?.runId !== initialReview)
          setError("確定版が更新されています。閉じて「総合環境評価から作成」を押すと最新の確定版を確認できます。");
        else if (!Array.isArray(data?.decks) || !Array.isArray(data?.pairs)) setError(fallback);
        else if (!data.decks.length) setError("確定版に対象デッキがありません。");
        else setSource(data);
      } catch {
        if (!controller.signal.aborted) setError(fallback);
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt, initialReview]);

  if (!source) return <div className="grid justify-items-start gap-3 overflow-y-auto p-5">
    {error ? <>
      <p role="alert" className="text-red-800">{error}</p>
      <button type="button" className={button} onClick={() => { setError(""); setAttempt(n => n + 1); }}>再読み込み</button>
    </> : <p role="status">総合環境評価の確定版を読み込んでいます…</p>}
  </div>;

  const decks = selectedDecks(source, options);
  const checked = new Set(decks.map(d => d.deckId));
  const missing = decks.filter(d => !d.card).length;
  const links = graph ? reviewLinks(decks, source.pairs, options.strongOnly) : [];
  const connected = new Set(links.flatMap(link => [link.from, link.to])).size;
  const tooFew = graph && decks.length < 2;
  const emptyGraph = graph && !links.length;

  function create() {
    if (!source || busy || emptyGraph) return;
    try {
      if (onCreate(createReviewDraft(source, options, kind))) close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "作品を作成できませんでした。");
    }
  }
  return <>
    <div className="grid gap-3 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3">
        <strong>{source.environmentName}</strong>
        <span className="text-xs tabular-nums text-slate-600">確定版　{formatJstDateTime(source.asOf)}（JST）時点</span>
      </div>
      <p className="text-[13px] leading-relaxed text-slate-600">サイトの最新デッキアイコンを使います。作品を保存するときに、未登録のアイコンだけを共通画像ライブラリに追加します。</p>
      {graph ? <GraphOptions decks={[...source.decks].sort((a, b) =>
        (b.encounterRate ?? -1) - (a.encounterRate ?? -1) || a.deckId.localeCompare(b.deckId))}
        options={options} checked={checked} change={next => { setOptions(next); setError(""); }} /> : <>
        <p className="font-semibold">同じTier内は遭遇率順です。{decks.some(d => d.tier === null) && "評価保留はTier 5に含めます。"}</p>
        <TierPreview decks={decks} />
      </>}
    </div>
    <footer className="grid max-h-[54dvh] shrink-0 gap-2 overflow-y-auto border-t border-slate-200 p-3 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <strong role="status">{decks.length}デッキ{graph && `選択 ・ ${connected}デッキ表示 ・ 矢印${links.length}本`}</strong>
        <span className="text-xs text-slate-600">新規作品として開きます。自動保存はされません。</span>
      </div>
      {missing > 0 && <p role="status" className="text-xs text-amber-900">デッキアイコンがない{missing}件はクラスアイコンを使います。</p>}
      {graph && connected > 0 && connected < decks.length && <p className="text-xs text-slate-600">矢印がつながらない{decks.length - connected}デッキは非表示です。作成後に矢印を追加できます。</p>}
      {emptyGraph && !tooFew && <p role="status" className="text-amber-900">表示できる矢印がありません。対象デッキ{options.strongOnly && "や「かなり有利」の条件"}を変更してください。</p>}
      {tooFew && <p role="status" className="text-amber-900">デッキを2つ以上選んでください。</p>}
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={button} onClick={close}>キャンセル</button>
        <button type="button" className={button + " border-transparent bg-ink text-white hover:bg-slate-700"}
          disabled={busy || emptyGraph} onClick={create}>{graph ? "新規相関図を作成" : "新規Tier表を作成"}</button>
      </div>
    </footer>
  </>;
}

export function ReviewImport({ kind, busy, initialReview, onCreate }: Props) {
  const { id, trigger, dialog, open, setOpen, close, dialogEvents } = useDeckDialog();
  const [requested, setRequested] = useState(initialReview);
  useEffect(() => { if (initialReview) setOpen(true); }, [initialReview, setOpen]);
  return <>
    <button type="button" ref={trigger} disabled={busy} aria-haspopup="dialog" aria-expanded={open}
      aria-controls={open ? id : undefined} onClick={() => { setRequested(undefined); setOpen(true); }}
      className="inline-flex items-center gap-2 font-semibold text-emerald-800">
      <ListPlus size={18} aria-hidden="true" />総合環境評価から作成
    </button>
    {open && createPortal(<dialog ref={dialog} id={id} aria-labelledby={id + "-title"} {...dialogEvents}
      className="fixed inset-0 m-auto max-h-[94dvh] w-[calc(100%-1rem)] max-w-[54rem] flex-col overflow-hidden rounded-xl border border-slate-300 bg-white p-0 text-sm text-ink shadow-xl backdrop:bg-slate-900/50 open:flex [overflow-wrap:anywhere]">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 sm:px-5">
        <h2 id={id + "-title"} className="text-base font-bold sm:text-lg">総合環境評価から{kind === "tier" ? "Tier表" : "相関図"}を作成</h2>
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-slate-100" onClick={close} aria-label="閉じる">
          <X aria-hidden="true" size={19} />
        </button>
      </header>
      <ReviewContents initialReview={requested} kind={kind} busy={busy} onCreate={onCreate} close={close} />
    </dialog>, document.body)}
  </>;
}
