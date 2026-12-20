import type { ReactNode } from "react";
import { ClassIcon, DeckIcon, DeckLabel } from "@/components/ClassIcon";

type MatrixDeck = { deckId: string | number; name: string; className: string };

export function ReviewIcon({ deck }: { deck: Pick<MatrixDeck, "name" | "className"> }) {
  // The 160px class art includes wide margins around the centered emblem.
  return <span aria-hidden="true" className="inline-flex shrink-0">
    <DeckIcon name={deck.name} className={deck.className} size={32} fallback={
      <span className="inline-flex size-8 overflow-hidden rounded-full bg-slate-900">
        <ClassIcon className={deck.className} size={32} imageClassName="scale-[2.15] brightness-125" />
      </span>
    } />
  </span>;
}

const judgments = [
  { rating: 2, label: "有利", mark: "◎", color: "bg-emerald-700 text-white" },
  { rating: 1, label: "微有利", mark: "○", color: "bg-emerald-50 text-emerald-900" },
  { rating: 0, label: "五分", mark: "△", color: "bg-slate-100 text-ink" },
  { rating: -1, label: "微不利", mark: "▲", color: "bg-red-50 text-red-800" },
  { rating: -2, label: "不利", mark: "×", color: "bg-red-700 text-white" },
];
export const judgmentByRating = new Map(judgments.map(item => [item.rating, item]));

export function JudgmentLegend() {
  return (
    <ul aria-label="総合判定の凡例" className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
      {judgments.map(item => <li key={item.rating} className="inline-flex items-center gap-1">
        <b className={item.color + " inline-block min-w-5 rounded text-center"}>{item.mark}</b>{item.label}
      </li>)}
    </ul>
  );
}

export function ReviewMatrixTable<D extends MatrixDeck>({ visible, label, cell }: {
  visible: D[]; label: (deck: D) => string; cell: (row: D, col: D) => ReactNode;
}) {
  return <div className="matrix-scrollbar isolate my-2 max-h-[65vh] overflow-auto">
      <table className="w-full table-fixed border-separate border-spacing-0 text-sm" style={{ minWidth: 128 + visible.length * 84 }}>
        <colgroup><col className="w-32 sm:w-36" />{visible.map(deck => <col key={deck.deckId} />)}</colgroup>
        <thead><tr>
          <th className="sticky left-0 top-0 z-30 border-b border-slate-200 bg-white p-1 text-left text-xs">使用 ＼ 対面</th>
          {visible.map(deck => <th key={deck.deckId} scope="col" aria-label={deck.name} title={deck.name} className="sticky top-0 z-20 border-b border-slate-200 bg-white p-1 align-top">
            <span className="flex flex-col items-center gap-1 text-xs"><ReviewIcon deck={deck} /><DeckLabel name={label(deck)} className={deck.className} /></span>
          </th>)}
        </tr></thead>
        <tbody>{visible.map(row => <tr key={row.deckId}>
          <th scope="row" aria-label={row.name} title={row.name} className="sticky left-0 z-10 border-x border-b border-slate-200 bg-white p-1 text-left">
            <span className="flex items-center gap-1.5 text-xs"><ReviewIcon deck={row} /><DeckLabel name={label(row)} className={row.className} /></span>
          </th>
          {visible.map(col => {
            if (row.deckId === col.deckId) return <td key={col.deckId} className="border-b border-r border-slate-200 text-center text-muted" aria-label="ミラー・評価対象外" title="ミラー・評価対象外">－</td>;
            return <td key={col.deckId} className="border-b border-r border-slate-200 p-0.5 text-center">{cell(row, col)}</td>;
          })}
        </tr>)}</tbody>
      </table></div>;
}
