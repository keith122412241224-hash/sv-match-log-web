import { CardText } from "@/components/cards/CardText";
import Image from "next/image";
import Link from "next/link";
import { articleImageUrl, imageId, youtubeId, type ArticleContent } from "@/lib/editorial-article";
import type { PublishedReport } from "@/lib/environment-report";
import { jst } from "@/lib/environment-review/publication";
import { PublishedTierList } from "./PublishedTierList";
import { WinterCardArt, winterIntro, winterReport } from "./WinterCardArt";
import { Ranking } from "./ReportArticle";

export function EditorialBody({ content, sources, preview = false }: {
  content: ArticleContent & { slug?: string };
  sources: PublishedReport[];
  preview?: boolean;
}) {
  function picture(id: string, alt: string, cover = false) {
    if (!imageId.test(id)) return null;
    const src = articleImageUrl(id, preview);
    return <a className="block" href={src} target="_blank" rel="noopener noreferrer" aria-label={(alt || "記事画像") + "を拡大する（別タブ）"}>
      <Image src={src} alt={alt} width={1920} height={1080} loading={cover ? "eager" : "lazy"}
        unoptimized className="mx-auto h-auto w-full rounded-lg" />
    </a>;
  }

  return <article className="grid min-w-0 gap-5 break-words leading-8">
    {content.cover && picture(content.cover, content.title, true)}
    {content.blocks.map((block, index) => {
      switch (block.type) {
        case "heading":
          return <h2 key={index} className="mt-3 text-balance border-l-4 border-emerald-600 pl-3 text-xl font-bold leading-snug"><CardText>{block.text}</CardText></h2>;
        case "text": {
          const prev = content.blocks[index - 1];
          const intro = content.slug === winterReport && prev?.type === "heading"
            ? winterIntro(prev.text, block.text) : null;
          const body = <p key={index} className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]"><CardText>{intro?.text ?? block.text}</CardText></p>;
          return intro ? <div key={index} className="min-w-0 space-y-4">
            <WinterCardArt cards={intro.cards} />
            {body}
          </div> : body;
        }
        case "image":
          return <figure key={index} className="min-w-0 space-y-1">
            {picture(block.id, block.alt)}
            {block.alt && <figcaption className="text-center text-sm leading-6 text-muted"><CardText>{block.alt}</CardText></figcaption>}
          </figure>;
        case "youtube": {
          const id = youtubeId(block.id);
          return id && <div className="min-w-0 space-y-2" key={index}>
            <iframe className="aspect-video w-full rounded-lg border-0" loading="lazy"
              src={"https://www.youtube-nocookie.com/embed/" + id}
              title={"YouTube動画｜" + content.title} referrerPolicy="strict-origin-when-cross-origin"
              allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
            <a className="text-sm font-semibold underline" href={"https://youtu.be/" + id} target="_blank" rel="noopener noreferrer">YouTubeで開く</a>
          </div>;
        }
        case "stats": {
          const source = sources.find(r => r.slug === block.slug);
          if (!source) return preview
            ? <p key={index} className="text-sm text-muted">公開中の集計を選んでください。</p> : null;
          const facts = source.facts;
          const rows = block.kind === "tier" ? null : facts[block.kind];
          const tier = rows === null;
          if (rows && !rows.length) return null;
          return <section key={index} className="min-w-0 space-y-2">
            {tier
              ? <div className="rounded-md border bg-white p-5"><h2 className="text-xl font-bold">評価確定時のTier表</h2><PublishedTierList decks={facts.tiers} /></div>
              : <Ranking title={block.kind === "wins" ? "勝率 TOP5" : "遭遇率 TOP5"} rows={rows} />}
            <p className="text-sm leading-6 text-muted">
              {jst(tier ? facts.tierStart : facts.start)} ～ {jst(facts.end)} JST
              {!tier && " ／ 全ランク（未登録を含む） ／ 全体 " + facts.total.toLocaleString("ja-JP") + "戦"}<br />
              <Link prefetch={false} className="underline" href={"/reports/" + source.slug}>集計元と条件を見る</Link>
            </p>
          </section>;
        }
      }
    })}
  </article>;
}
