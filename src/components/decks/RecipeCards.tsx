"use client";

import { useMemo, useState } from "react";
import { Minus, Plus, Search } from "lucide-react";
import { Input, Select } from "@/components/Field";
import { catalog } from "@/lib/card-catalog";
import { defaults, indexCards, leaders, searchCards } from "@/lib/card-search";
import type { BuildCard } from "@/lib/member-decks";

const byId = new Map(catalog.cards.map(card => [card.id, card]));
const stepper = "grid size-11 shrink-0 place-items-center rounded-lg text-emerald-700 hover:bg-emerald-50 disabled:opacity-30";

export default function RecipeCards({ cards, onChange, className, total }: {
  cards: BuildCard[]; onChange: (cards: BuildCard[]) => void; className: string; total: number;
}) {
  const [searching, setSearching] = useState(!cards.length);
  const [query, setQuery] = useState("");
  const [cost, setCost] = useState("");
  const [limit, setLimit] = useState(12);
  const pool = useMemo(() => indexCards(catalog.cards.filter(card => !card.token &&
    (card.leader === 0 || leaders[card.leader] === className)), catalog.packs), [className]);
  const results = useMemo(() => searchCards(pool, { ...defaults, query, cost }), [pool, query, cost]);
  const quantities = new Map(cards.map(item => [item.id, item.count]));

  function update(id: number, count: number) {
    if (count < 0 || count > 3 || total + count - (quantities.get(id) ?? 0) > 40) return;
    const next = cards.filter(item => item.id !== id);
    if (count) next.push({ id, count });
    next.sort((a, b) => (byId.get(a.id)?.cost ?? 0) - (byId.get(b.id)?.cost ?? 0) || a.id - b.id);
    onChange(next);
  }

  function item(id: number) {
    const card = byId.get(id);
    const count = quantities.get(id) ?? 0;
    const name = card?.name ?? "カード " + id;
    return <li key={id} className="flex items-center gap-1.5 border-t border-slate-200 text-sm first:border-t-0">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">{card?.cost ?? "?"}</span>
      <span className="flex-1 py-2 font-semibold [overflow-wrap:anywhere]">{name}</span>
      <div className="flex shrink-0 items-center">
        <button type="button" className={stepper} aria-label={name + "を1枚減らす"} disabled={!count}
          onClick={() => update(id, count - 1)}><Minus size={17} aria-hidden /></button>
        <span className="font-bold tabular-nums">{count}</span>
        <button type="button" className={stepper} aria-label={name + "を1枚増やす"} disabled={count >= 3 || total >= 40}
          onClick={() => update(id, count + 1)}><Plus size={17} aria-hidden /></button>
      </div>
    </li>;
  }

  return <div className="grid gap-2">
    <button type="button" aria-expanded={searching}
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-50 text-sm font-bold text-emerald-700"
      onClick={() => setSearching(!searching)}>
      <Search size={16} aria-hidden />{searching ? "カード検索を閉じる" : "カードを検索して追加"}
    </button>
    {searching && <>
      <p className="text-xs text-muted">{className}・ニュートラルから選択できます。各3枚まで。</p>
      <div className="grid grid-cols-[1fr_6.5rem] gap-2">
        <Input type="search" value={query} maxLength={100} aria-label="カード検索" placeholder="カード名・能力"
          onChange={e => { setQuery(e.target.value); setLimit(12); }}
          onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); } }} />
        <Select aria-label="コスト" value={cost} onChange={e => { setCost(e.target.value); setLimit(12); }}>
          <option value="">コスト</option>
          {Array.from({ length: 11 }, (_, n) => <option key={n} value={n}>{n === 10 ? "10以上" : n}</option>)}
        </Select>
      </div>
      <div className="max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 px-2">
        {!results.length && <p className="py-4 text-sm text-muted">該当するカードがありません。</p>}
        <ul aria-label="カード検索結果">{results.slice(0, limit).map(card => item(card.id))}</ul>
        {results.length > limit && <button type="button" className="min-h-11 w-full text-sm font-bold text-emerald-700"
          onClick={() => setLimit(limit + 12)}>さらに表示</button>}
      </div>
    </>}
    {total > 0 && <>
      <h4 className="mt-1 text-sm font-bold" aria-live="polite">採用中　{total} / 40枚</h4>
      <ul aria-label="採用中のカード">{cards.map(card => item(card.id))}</ul>
    </>}
  </div>;
}
