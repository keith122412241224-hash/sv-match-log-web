import Image from "next/image";
import { CardMention } from "@/components/cards/CardMention";

export const winterReport = "article-8597c4a5-6f24-4d97-8566-8dd58047e091";

const art = [
  { id: 11174110, name: "ウィンターハート・オーキス＆ツヴァイ", source: "https://x.com/shadowverse_jp/status/2134973727612063752" },
  { id: 11144110, name: "伝説の鳳凰・ほーちゃん", source: "https://x.com/shadowverse_jp/status/2134991973132161534" },
  { id: 11134120, name: "極夜の軌跡・ドロシー", source: "https://x.com/shadowverse_jp/status/2134988707140886838" },
  { id: 11164110, name: "聖冬の祈り・エイラ", source: "https://x.com/shadowverse_jp/status/2134987813745754371" },
  { id: 90064220, name: "エイラの祈祷", source: "https://x.com/shadowverse_jp/status/2134987813745754371" },
  { id: 10361120, name: "聖騎士の団員", source: "https://x.com/shadowverse_jp/status/2134988585179009491" },
  { id: 11154110, name: "月夜の吸血姫・ヴァンピィ", source: "https://x.com/shadowverse_jp/status/2134974798711464024" },
];

// Match the introductory line, not the section number. Reordering a section
// or moving a manually uploaded illustration before its text must remain safe.
export function winterIntro(heading: string, text: string) {
  const first = text.split("\n", 1)[0].replaceAll("\u2060", "");
  const card = art.find(c => first.startsWith(c.name + "（") ||
    (heading.startsWith(c.name + "の能力変更") && first.includes("「" + c.name + "」")));
  if (!card) return null;
  const cards = card.id === 11164110 ? [card, ...art.filter(c => c.id === 90064220)] : [card];
  return { cards, text: text.replaceAll("\u2060", "") };
}

export function WinterCardArt({ cards }: { cards: typeof art }) {
  return cards.map(({ id, name, source }) => {
    const src = "/report-media/2026-12-21/" + id + ".webp";
    return <figure key={id} className="min-w-0 space-y-1">
      <a className="block" href={src} target="_blank" rel="noopener noreferrer" aria-label={name + "の発表画像を拡大する（別タブ）"}>
        <Image src={src} alt={name + (id === 10361120 ? "の変更前と変更後の能力" : "のカード能力")}
          width={1200} height={675} unoptimized loading="lazy" className="mx-auto h-auto w-full rounded-lg" />
      </a>
      <figcaption className="flex flex-wrap items-center justify-center gap-x-3 text-sm leading-6 text-muted">
        <CardMention label={name} ids={[id]} />
        <a className="underline" href={source} target="_blank" rel="noopener noreferrer">公式Xの発表</a>
      </figcaption>
    </figure>;
  });
}
