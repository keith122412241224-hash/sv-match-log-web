import { ClassIcon } from "@/components/ClassIcon";
import { tierLabel } from "@/lib/environment-review/publication";

const tierNames = ["環境トップ", "環境上位", "環境中堅", "環境下位", "環境下位・評価材料不足"];
export type PublishedDeck = { tier: number; name: string; className: string | null };
export function PublishedTierList({ decks: all }: { decks: PublishedDeck[] }) {
  return (
    <dl className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
      {tierNames.map((label, index) => {
        const tier = index + 1;
        const decks = all.filter(deck => deck.tier === tier);
        return <div key={tier} className="grid grid-cols-[5rem_minmax(0,1fr)] items-start gap-3 py-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
          <dt><strong>{tierLabel(tier)}</strong><span className="block text-xs text-muted">{label}</span></dt>
          <dd className="flex min-w-0 flex-wrap items-center gap-2">
            {decks.map((deck, position) => <span key={position} className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-sm font-semibold">
              {deck.className && <ClassIcon className={deck.className} size={24} />}
              <span className="min-w-0 break-all">{deck.name}</span>
            </span>)}
            {decks.length === 0 && <span className="py-1 text-sm text-muted">該当なし</span>}
          </dd>
        </div>;
      })}
    </dl>
  );
}
