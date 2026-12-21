import Link from "next/link";
import { guideHref } from "@/lib/deck-guide-paths";
import { DeckIcon, DeckLabel } from "@/components/ClassIcon";
import { tierLabel } from "@/lib/environment-review/publication";

const tierNames = ["環境トップ", "環境上位", "環境中堅", "環境下位", "環境下位・評価材料不足"];
export type PublishedDeck = { tier: number; name: string; className: string | null };
export function PublishedTierList({ decks: all, linkGuides = false }: { decks: PublishedDeck[]; linkGuides?: boolean }) {
  return (
    <dl className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
      {tierNames.map((label, index) => {
        const tier = index + 1;
        const decks = all.filter(deck => deck.tier === tier);
        return <div key={tier} className="grid min-w-0 items-start gap-2 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
          <dt className="flex flex-wrap items-baseline gap-x-2 sm:block"><strong>{tierLabel(tier)}</strong><span className="block text-xs text-muted">{label}</span></dt>
          <dd className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            {decks.map((deck, position) => {
              const href = linkGuides && guideHref(deck);
              const style = "inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-[13px] font-semibold leading-4 sm:gap-2 sm:px-2 sm:text-sm";
              const label = <><DeckIcon name={deck.name} className={deck.className} size={32} />
                <DeckLabel name={deck.name} className={deck.className} /></>;
              return href ? <Link key={position} href={href} prefetch={false} aria-label={deck.name + "の攻略"}
                className={style + " min-h-11 text-emerald-800 hover:underline"}>{label}</Link>
                : <span key={position} className={style}>{label}</span>;
            })}
            {decks.length === 0 && <span className="py-1 text-sm text-muted">該当なし</span>}
          </dd>
        </div>;
      })}
    </dl>
  );
}
