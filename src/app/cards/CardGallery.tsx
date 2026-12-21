"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ExternalLink, ImageOff, Shield, Sword, X, ZoomIn, ZoomOut } from "lucide-react";
import { announcedChange, cardImagePath, catalog, previewRelease, previewSource } from "@/lib/card-catalog";
import { kinds, leaders, officialCard, rarities, type CardAbilities, type SearchCard } from "@/lib/card-search";
import { namedCards } from "@/lib/card-mentions";
import { representativeDeck } from "@/lib/deck-portraits";

const packs: Record<string, string> = catalog.packs;
const nameCounts = new Map<string, number>();
for (const { name } of catalog.cards) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);

function CardImage({ card, size = "tile", defer = false }: { card: SearchCard; size?: "tile" | "compact" | "large"; defer?: boolean }) {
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
    (size === "large" ? "w-[min(68vw,42dvh,268px)]" : size === "compact" ? "w-full" : "w-[92%] max-w-[194px]")}>
    {failed ? <span className="flex h-full flex-col items-center justify-center gap-2 rounded-lg bg-slate-100 px-1 text-xs text-muted">
      <ImageOff size={24} aria-hidden="true" />画像を表示できません
    </span> :
      (!defer || visible) && <Image unoptimized src={cardImagePath(card)} width={318} height={412}
        alt="" loading={size === "tile" ? "lazy" : "eager"} decoding="async" className="h-auto w-full object-contain"
        onError={() => setFailed(true)} />}
  </span>;
}

type Navigation = { source: string; open: (cards: readonly SearchCard[]) => void };

function AbilityText({ text, nav }: { text: string; nav: Navigation }) {
  if (text === "") return <p className="text-sm text-muted">能力なし</p>;
  return <div className="space-y-2 text-[15px] leading-[1.8] [overflow-wrap:anywhere]">
    {text.split("\n\n").map((block, i) =>
      <p key={i} className="whitespace-pre-wrap border-t border-slate-200 pt-2 first:border-0 first:pt-0">
        {block.split(/(【[^【】\n]+】|『[^『』\n]+』)/u).map((part, j) => {
          if (j % 2 === 0) return part;
          if (part.startsWith("【")) return <strong key={j} className="text-emerald-800">{part}</strong>;
          const name = part.slice(1, -1);
          const matches = namedCards(name);
          if (name === nav.source || !matches.length) return part;
          return <span key={j}>『<button type="button" className="card-mention"
            aria-label={name + "のカード詳細を見る"} onClick={() => nav.open(matches)}>{name}</button>』</span>;
        })}
      </p>)}
  </div>;
}

function Abilities({ value, nav }: { value: CardAbilities; nav: Navigation }) {
  return <>
    {value.evolvedAbility !== null && <p className="text-sm font-bold">進化前</p>}
    <AbilityText nav={nav} text={value.ability} />
    {value.evolvedAbility !== null && <>
      <p className="mt-2 text-sm font-bold">進化後</p>
      <AbilityText nav={nav} text={value.evolvedAbility} />
    </>}
  </>;
}

function CardStats({ card, values }: { card: SearchCard; values: Pick<SearchCard, "cost" | "atk" | "life"> }) {
  return <div className="flex flex-wrap gap-x-3 gap-y-1 font-semibold tabular-nums">
    <span>コスト {values.cost}</span>
    {card.kind === 1 && <>
      <span className="inline-flex items-center gap-1 text-sky-800"><Sword size={15} aria-hidden="true" />攻撃力 {values.atk}</span>
      <span className="inline-flex items-center gap-1 text-rose-700"><Shield size={15} aria-hidden="true" />体力 {values.life}</span>
    </>}
  </div>;
}

type DetailsProps = { dismiss: () => void } & ({ card: SearchCard } | { ids: number[] });
type Screen = { cards: readonly SearchCard[]; top: number; focus: number; zoom: boolean };
const screenFor = (cards: readonly SearchCard[]): Screen => ({ cards, top: 0, focus: -1, zoom: false });

export function CardDetails(props: DetailsProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [trail, setTrail] = useState(() => [screenFor("card" in props
    ? [props.card] : catalog.cards.filter(c => props.ids.includes(c.id)))]);
  const current = trail[trail.length - 1];
  const card = current.cards.length === 1 ? current.cards[0] : null;
  const zoom = current.zoom;

  function open(cards: readonly SearchCard[]) {
    const panel = body.current;
    if (!panel) return;
    const focus = Array.from(panel.querySelectorAll("button")).findIndex(b => b === document.activeElement);
    const previous = { ...current, top: panel.scrollTop, focus };
    setTrail([...trail.slice(0, -1), previous, screenFor(cards)]);
  }

  // A single dialog owns the entire trip from the article to related cards.
  // Returning restores the exact paragraph, image size and keyboard focus.
  useLayoutEffect(() => {
    if (!dialog.current?.open || !body.current) return;
    body.current.scrollTop = current.top;
    (body.current.querySelectorAll("button")[current.focus] ?? title.current)?.focus({ preventScroll: true });
  }, [current.cards, current.focus, current.top, trail.length]);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    const previous = document.documentElement.style.overflowY;
    document.documentElement.style.overflowY = "hidden";
    return () => { document.documentElement.style.overflowY = previous; };
  }, []);

  return <dialog ref={dialog} aria-labelledby="card-title" onClose={props.dismiss}
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    className="!m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-md overflow-hidden rounded-2xl border border-slate-300 bg-white p-0 text-ink shadow-xl backdrop:bg-black/65 open:flex open:flex-col">
    <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 py-1 pl-4 pr-1">
      {trail.length > 1 && <button type="button" onClick={() => setTrail(trail.slice(0, -1))}
        className="-ml-2 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-1 text-sm font-semibold text-emerald-800 hover:bg-slate-100">
        <ArrowLeft size={16} aria-hidden="true" />戻る
      </button>}
      <h2 ref={title} tabIndex={-1} id="card-title" className="flex-1 text-base font-bold leading-snug outline-none [overflow-wrap:anywhere]">
        {card?.name ?? "カードを選択"}
      </h2>
      <button type="button" onClick={() => dialog.current?.close()} aria-label="閉じる"
        className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-slate-100 focus-visible:outline-emerald-700">
        <X aria-hidden="true" size={21} />
      </button>
    </div>
    <div ref={body} className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-3 text-sm sm:p-4">
      {!card ? <div className="space-y-2">
        {!current.cards.length && <p role="status">カードが見つかりません。ページを再読み込みしてください。</p>}
        {current.cards.map(c => <button key={c.id} type="button" onClick={() => open([c])}
          className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-2 text-left hover:bg-emerald-50">
          <span className="w-16 shrink-0"><CardImage card={c} size="compact" /></span>
          <span className="space-y-1">
            <span className="block font-bold">{c.name}</span>
            <span className="block text-xs text-muted">{packs[c.pack]}{c.preview && "（先行公開）"}</span>
            <span className="block text-xs">{leaders[c.leader]}　コスト {c.cost}</span>
          </span>
        </button>)}
      </div> : <CardContent key={card.id} card={card} zoom={zoom} open={open}
        toggleZoom={() => setTrail([...trail.slice(0, -1), { ...current, zoom: !zoom }])} />}
    </div>
  </dialog>;
}

function CardContent({ card, zoom, open, toggleZoom }: {
  card: SearchCard; zoom: boolean; open: Navigation["open"]; toggleZoom: () => void;
}) {
  const deck = representativeDeck(card.id);
  const nav = { source: card.name, open };
  const starter = card.starter;
  const change = announcedChange(card);
  const sourceName = card.preview ? "公式の第11弾特設ページ" : "公式Deck Portal";
  return <>
    <div className={zoom ? "space-y-3" : "flex items-center gap-3"}>
      <button type="button" onClick={toggleZoom} aria-label={zoom ? "画像を縮小" : "画像を拡大"}
        className={"relative mx-auto block shrink-0 rounded-lg focus-visible:outline-emerald-700 " +
          (zoom ? "w-fit" : "w-[33%] max-w-[120px]")}>
        <CardImage card={card} size={zoom ? "large" : "compact"} />
        <span className="absolute bottom-0 right-0 rounded-full border border-slate-200 bg-white p-1 text-ink shadow-sm">
          {zoom ? <ZoomOut size={16} /> : <ZoomIn size={16} />}
        </span>
      </button>
      <div className="flex-1 space-y-2 text-[13px]">
        <p className="flex flex-wrap gap-x-2 gap-y-1 font-semibold">
          <span>{leaders[card.leader]}</span><span>{kinds[card.kind]}</span>
          <span className="text-emerald-700">{card.token ? "トークン" : rarities[card.rarity]}</span>
        </p>
        <CardStats card={card} values={card} />
        {!!card.tribes.length && <p className="text-muted">{card.tribes.join("・")}</p>}
      </div>
    </div>
    {card.preview && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">
      先行公開　{previewRelease}
    </p>}
    <section aria-label="カード能力" className="space-y-2">
      <h3 className="text-sm font-bold">{change ? "変更前の能力" : starter ? "通常版の能力" : "能力"}</h3>
      <Abilities nav={nav} value={card} />
    </section>
    {card.crest && <section aria-label="クレスト" className="space-y-2 rounded-lg bg-slate-50 p-3">
      <h3 className="text-sm font-bold">クレスト</h3>
      <AbilityText nav={nav} text={card.crest} />
    </section>}
    {change && <section aria-label="変更後の能力" className="space-y-2 rounded-lg border border-emerald-600 p-3">
      <h3 className="text-sm font-bold">変更後の能力（12月24日メンテナンス後）</h3>
      <AbilityText nav={nav} text={change.after} />
      <a href={change.source} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline">
        公式の能力変更のお知らせ
      </a>
    </section>}
    {starter && <section aria-label="スターター版" className="space-y-2 rounded-lg bg-slate-50 p-3">
      <h3 className="text-sm font-bold">スターター版</h3>
      <CardStats card={card} values={starter} />
      {starter.ability === card.ability && starter.evolvedAbility === card.evolvedAbility
        ? <p className="text-sm text-muted">能力文は通常版と同じです。</p>
        : <Abilities nav={nav} value={starter} />}
    </section>}
    {(!card.token || deck) && <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 border-t border-slate-200 pt-3 text-[13px] leading-5">
      {!card.token && <>
        <dt className="text-muted">収録</dt><dd>{packs[card.pack]}</dd>
        <dt className="text-muted">ローテーション</dt><dd>{card.preview ? "実装前" : card.rotation ? "対象" : "対象外"}</dd>
      </>}
      {deck && <><dt className="text-muted">SVMLの代表カード</dt><dd>{deck}</dd></>}
    </dl>}
    <p className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-muted">
      <span>カード画像・能力文 © Cygames, Inc.</span>
      <a href={card.preview ? previewSource : officialCard(card.id)} target="_blank" rel="noopener noreferrer" aria-label={card.name + "の出典（" + sourceName + "、新しいタブ）"}
        className="inline-flex min-h-11 items-center gap-1 underline underline-offset-2">
        {sourceName}<ExternalLink size={12} aria-hidden="true" />
      </a>
    </p>
  </>;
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
            {card.preview && <span className="rounded bg-emerald-50 px-1 font-semibold text-emerald-800">先行公開</span>}
            {announcedChange(card) && <span className="font-semibold text-emerald-800">12/24 能力変更</span>}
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
