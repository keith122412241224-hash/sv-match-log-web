"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronDown, CircleX, Search, SlidersHorizontal, X } from "lucide-react";
import { announcedChange, catalog, previewDate, previewRelease, previewSource } from "@/lib/card-catalog";
import { CardFilters, defaults, indexCards, kinds, leaders, officialList, pageSize, rarities, searchCards } from "@/lib/card-search";
import { CardGallery } from "./CardGallery";

const packs: Record<string, string> = catalog.packs;
const index = indexCards(catalog.cards, packs);
const previews = catalog.cards.filter(c => c.preview);
const newCards = previews.filter(c => !c.token).length;
const changing = catalog.cards.find(announcedChange);
const packOptions = Object.entries(packs).filter(([id]) => id !== "90000").reverse();
const tribes = [...new Set(catalog.cards.flatMap(c => c.tribes))].sort((a, b) => a.localeCompare(b, "ja"));
const selectStyle = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-1 text-sm text-ink min-[375px]:px-2 min-[375px]:text-base sm:text-sm";
const filters = ["kind", "rarity", "pack", "tribe", "rotation", "tokens"] as const;

export function CardSearch() {
  const [filter, setFilter] = useState<CardFilters>(defaults);
  const [limit, setLimit] = useState(pageSize);
  const input = useRef<HTMLInputElement>(null);
  const [expanded, setExpanded] = useState(false);
  const rows = useMemo(() => searchCards(index, filter), [filter]);
  const extraCount = filters.filter(k => filter[k]).length;
  const hasFilters = Boolean(filter.query || filter.leader || filter.cost || extraCount || filter.previews);
  const tokenResults = !rows.length && !filter.tokens ? searchCards(index, { ...filter, tokens: true }).length : 0;
  function change(patch: Partial<CardFilters>) {
    setFilter(old => ({ ...old, ...patch }));
    setLimit(pageSize);
  }
  function reset() {
    change(defaults);
    setExpanded(false);
  }
  function select(key: "leader" | "kind" | "cost" | "pack" | "rarity" | "tribe", label: string, options: string[][]) {
    return <select className={selectStyle} aria-label={label} value={filter[key]}
      onChange={event => change({ [key]: event.target.value })}>
      <option value="">{label}</option>
      {options.map(([v, title]) => <option key={v} value={v}>{title}</option>)}
    </select>;
  }

  return <div className="min-w-0 space-y-4">
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4" role="search" aria-label="カードの検索条件">
      {previews.length > 0 && <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
        <div>
          <p className="font-bold">第11弾　先行公開 {newCards}枚・関連トークン {previews.length - newCards}枚</p>
          <p className="text-xs leading-5">{previewRelease}</p>
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
          <input type="checkbox" className="size-4 accent-emerald-700" checked={filter.previews}
            onChange={e => change({ previews: e.target.checked, rotation: false })} />先行公開のみ
        </label>
      </div>}
      <div className="flex min-h-12 items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 pl-3 pr-1 focus-within:ring-2 focus-within:ring-emerald-700">
        <Search size={19} className="shrink-0 text-emerald-700" aria-hidden="true" />
        <input ref={input} type="text" inputMode="search" enterKeyHint="search" autoComplete="off"
          maxLength={100} placeholder="例：疾走 エルフ" aria-label="カード名・よみがな・能力キーワード"
          value={filter.query} onChange={e => change({ query: e.target.value })}
          onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur(); }}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-base placeholder:text-muted focus:outline-none" />
        {filter.query && <button type="button" aria-label="検索語を消す" className="grid size-11 shrink-0 place-items-center text-muted"
          onClick={() => { change({ query: "" }); input.current?.focus(); }}><CircleX size={19} /></button>}
      </div>
      <div className="grid grid-cols-[1fr_82px_auto] gap-2 min-[375px]:grid-cols-[1fr_96px_auto] sm:grid-cols-[1.25fr_1fr_auto]">
        {select("leader", "クラス", leaders.map((name,i) => [String(i),name]))}
        {select("cost", "コスト", Array.from({ length: 11 }, (_,i) => [String(i), i === 10 ? "10以上" : String(i)]))}
        <button type="button" aria-controls="card-extra" aria-expanded={expanded}
          className="flex min-h-11 items-center justify-center gap-1 rounded-lg bg-slate-100 px-2 text-sm font-bold aria-expanded:text-emerald-700 sm:px-4"
          onClick={() => setExpanded(!expanded)}>
          <SlidersHorizontal className="hidden min-[375px]:block" size={15} aria-hidden="true" />詳細
        </button>
      </div>
      <div id="card-extra" hidden={!expanded}>
        <div className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-3">
          <div className="col-span-2">{select("pack","収録パック",packOptions)}</div>
          {select("kind","分類",kinds.map((v,i) => [String(i),v]).slice(1))}
          {select("rarity","レアリティ",rarities.map((v,i) => [String(i),v]).slice(1))}
          <div className="col-span-2">{select("tribe","タイプ",tribes.map(t => [t,t]))}</div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 text-sm">
          <label className="flex min-h-11 cursor-pointer items-center gap-2">
            <input type="checkbox" className="size-4 accent-emerald-700" checked={filter.rotation}
              onChange={e => change({ rotation: e.target.checked, previews: false })} />ローテーション対象のみ
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2">
            <input type="checkbox" className="size-4 accent-emerald-700" checked={filter.tokens}
              onChange={e => change({ tokens: e.target.checked })} />トークンを含む
          </label>
        </div>
      </div>
      {!expanded && extraCount > 0 && <div className="flex flex-wrap gap-1.5">
        {filters.filter(k => filter[k]).map(k => {
          const labels = { kind: kinds[Number(filter.kind)], rarity: rarities[Number(filter.rarity)],
            tribe: filter.tribe, pack: packs[filter.pack], rotation: "ローテーション", tokens: "トークンを含む" };
          return <button key={k} type="button" className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-50 px-2 text-xs font-semibold text-emerald-800"
            aria-label={labels[k] + "の条件を外す"} onClick={() => change({ [k]: defaults[k] })}>{labels[k]}<X aria-hidden="true" size={14} /></button>;
        })}
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-x-3 text-xs text-muted">
        <span>スペースで複数の語を指定できます</span>
        {hasFilters && <button type="button" onClick={reset} className="min-h-9 font-semibold text-emerald-700 underline">すべて解除</button>}
      </div>
    </div>
    {changing && !hasFilters && <button type="button" className="min-h-11 text-left text-sm font-semibold text-emerald-800 underline underline-offset-2"
      onClick={() => change({ query: changing.name })}>
      12/24 能力変更　{changing.name}を検索
    </button>}
    <div className="flex items-center justify-between gap-2">
      <div>
        <p role="status" aria-live="polite" aria-atomic="true" className="text-sm font-semibold">
          <strong className="mr-1 text-2xl tabular-nums">{rows.length}</strong>枚
        </p>
        <p className="text-xs text-muted"><time dateTime={catalog.asOf}>{catalog.asOf.replaceAll("-", "/")}</time>時点</p>
      </div>
      <select aria-label="並び順" value={filter.order} onChange={e => change({ order: e.target.value })}
        className="min-h-11 rounded-lg border border-slate-200 bg-white px-2 text-sm font-semibold">
        <option value="new">{filter.query.trim() ? "名前の一致を優先" : "新しいパック順"}</option>
        <option value="low">コストが低い順</option>
        <option value="high">コストが高い順</option>
        <option value="name">名前順</option>
      </select>
    </div>
    {rows.length ? <>
      <CardGallery cards={rows.slice(0, limit)} />
      {limit < rows.length && <button type="button" onClick={() => setLimit(n => n + pageSize)}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-bold text-emerald-700 hover:bg-slate-50">
        次の{Math.min(pageSize, rows.length - limit)}枚を表示<ChevronDown aria-hidden="true" size={16} />
      </button>}
    </> : <div className="space-y-3 rounded-xl border border-slate-200 bg-white px-4 py-7 text-center">
      <p className="font-bold">条件に合うカードがありません</p>
      {tokenResults ? <button className="min-h-11 rounded-lg bg-emerald-50 px-4 text-sm font-bold text-emerald-800" type="button"
        onClick={() => change({ tokens: true })}>トークンを含めて{tokenResults}枚を表示</button> :
        <p className="text-sm text-muted">検索語を短くするか、絞り込み条件を減らしてください。</p>}
      <button className="mx-auto block min-h-11 text-sm font-semibold underline" type="button" onClick={reset}>すべての条件を解除</button>
    </div>}
    <div className="text-xs leading-6 text-muted">
      <p>カード画像・能力文 © Cygames, Inc.　出典 <a href={officialList} target="_blank" rel="noopener noreferrer" className="font-bold underline">公式Deck Portal</a></p>
      {previews.length > 0 && <p>先行公開分は<a href={previewSource} target="_blank" rel="noopener noreferrer" className="font-bold underline">公式の第11弾特設ページ</a>
        （<time dateTime={previewDate}>{previewDate.replaceAll("-", "/")}</time>発表分）を参照しています。ローテーション対象のみの検索には含みません。</p>}
      <p>能力は「進化時」「超進化時」などのキーワードで検索できます。</p>
    </div>
  </div>;
}
