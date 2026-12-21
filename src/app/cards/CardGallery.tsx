"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ExternalLink, ImageOff, Shield, Sword, X } from "lucide-react";
import catalog from "@/data/card-index.json";
import { kinds, leaders, officialCard, rarities, type SearchCard } from "@/lib/card-search";
import { representativeDeck } from "@/lib/deck-portraits";

const packs: Record<string, string> = catalog.packs;
const nameCounts = new Map<string, number>();
for (const { name } of catalog.cards) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);

function CardImage({ card, enlarged = false, defer = false }: { card: SearchCard; enlarged?: boolean; defer?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(false);
  const frame = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!defer || visible || !frame.current) return;
    // Some mobile browsers preload several screens despite loading="lazy".
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setVisible(true);
    }, { rootMargin: "180px 0px" });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [defer, visible]);
  return <span ref={frame} className={"mx-auto block aspect-[318/412] " +
    (enlarged ? "w-[min(58vw,34dvh,252px)]" : "w-[92%] max-w-[194px]")}>
    {failed ? <span className="flex h-full flex-col items-center justify-center gap-2 rounded-lg bg-slate-100 px-1 text-xs text-muted">
      <ImageOff size={24} aria-hidden="true" />画像を表示できません
    </span> :
      (!defer || visible) && <Image unoptimized src={"/card-images/" + card.id + ".webp"} width={318} height={412}
        alt="" loading={enlarged ? "eager" : "lazy"} decoding="async" className="h-auto w-full object-contain"
        onError={() => setFailed(true)} />}
  </span>;
}

export function CardDetails({ card, dismiss }: { card: SearchCard; dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const deck = representativeDeck(card.id);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    const previous = document.documentElement.style.overflowY;
    document.documentElement.style.overflowY = "hidden";
    return () => { document.documentElement.style.overflowY = previous; };
  }, []);

  return <dialog ref={dialog} aria-labelledby="card-title" onClose={dismiss}
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    className="!m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-md overflow-hidden rounded-2xl border border-slate-300 bg-white p-0 text-ink shadow-xl backdrop:bg-black/65 open:flex open:flex-col">
    <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 py-1 pl-4 pr-1">
      <h2 id="card-title" className="flex-1 text-base font-bold leading-snug [overflow-wrap:anywhere]">{card.name}</h2>
      <button type="button" onClick={() => dialog.current?.close()} aria-label="閉じる"
        className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-slate-100 focus-visible:outline-emerald-700">
        <X aria-hidden="true" size={21} />
      </button>
    </div>
    <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-4 text-sm">
      <CardImage card={card} enlarged />
      <p className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-sm font-semibold">
        <span>{leaders[card.leader]}</span><span>{kinds[card.kind]}</span>
        <span className="text-emerald-700">{card.token ? "トークン" : rarities[card.rarity]}</span>
      </p>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 rounded-lg bg-slate-50 px-2 py-2 font-bold tabular-nums">
        <span>コスト {card.cost}</span>
        {card.kind === 1 && <>
          <span className="inline-flex items-center gap-1 text-sky-800"><Sword size={16} aria-hidden="true" />攻撃力 {card.atk}</span>
          <span className="inline-flex items-center gap-1 text-rose-700"><Shield size={16} aria-hidden="true" />体力 {card.life}</span>
        </>}
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px] leading-5">
        {!card.token && <>
          <dt className="text-muted">収録</dt><dd>{packs[card.pack]}</dd>
          <dt className="text-muted">ローテーション</dt><dd>{card.rotation ? "対象" : "対象外"}</dd>
        </>}
        {!!card.tribes.length && <><dt className="text-muted">タイプ</dt><dd>{card.tribes.join("・")}</dd></>}
        {deck && <><dt className="text-muted">SVMLの代表カード</dt><dd>{deck}</dd></>}
      </dl>
      {!!card.keywords.length && <div>
        <p className="mb-1.5 text-xs text-muted">能力文のキーワード（進化後を含む）</p>
        <ul className="flex flex-wrap gap-1.5">{card.keywords.map(keyword =>
          <li key={keyword} className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800">{keyword}</li>)}</ul>
      </div>}
      {card.starter && <p className="text-xs leading-5 text-amber-800">スターターでは能力が異なります。</p>}
      <p className="text-center text-xs text-muted">カード画像 © Cygames, Inc.</p>
    </div>
    <div className="shrink-0 border-t border-slate-200 p-3">
      <a href={officialCard(card.id)} target="_blank" rel="noopener noreferrer" aria-label={card.name + "の能力全文を公式で見る（新しいタブ）"}
        className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-50 px-2 text-sm font-bold text-emerald-800 hover:underline">
        能力全文を公式で見る<ExternalLink size={15} aria-hidden="true" />
      </a>
    </div>
  </dialog>;
}

export function CardGallery({ cards }: { cards: SearchCard[] }) {
  const [selected, setSelected] = useState<SearchCard | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  return <>
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 md:gap-3" aria-label="検索結果">
      {cards.map((card, i) => <li key={card.id}>
        <button type="button" aria-haspopup="dialog"
          onClick={event => { trigger.current = event.currentTarget; setSelected(card); }}
          className="flex h-full w-full flex-col items-center rounded-xl border border-slate-200 bg-white px-1.5 pb-3 pt-2.5 text-center hover:border-emerald-700 hover:bg-slate-50 focus-visible:outline-emerald-700">
          <CardImage card={card} defer={i >= 4} />
          <span className="mt-2 text-[13px] font-bold leading-snug [overflow-wrap:anywhere] min-[390px]:text-sm">{card.name}</span>
          <span className="mt-1 flex flex-wrap justify-center gap-x-2 text-xs leading-5 text-slate-600">
            <span>{leaders[card.leader]}</span><span>コスト {card.cost}</span>
            {card.token && <span className="text-sky-800">トークン</span>}
          </span>
          {(nameCounts.get(card.name) ?? 0) > 1 && <span className="mt-1 text-xs text-muted">{packs[card.pack]}</span>}
        </button>
      </li>)}
    </ul>
    {selected && <CardDetails card={selected} dismiss={() => {
      setSelected(null);
      trigger.current?.focus({ preventScroll: true });
    }} />}
  </>;
}
