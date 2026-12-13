import Image from "next/image";

const charts = [
  ["recommendations", "今作るべきデッキ", "おすすめSは兎ビショップ、実験体ウィッチ、ミッドレンジナイトメア"],
  ["strength", "強さ・流行度", "強さ・流行度Sは兎ビショップ、ミッドレンジナイトメア、コンボエルフ、実験体ウィッチ"],
  ["rotation", "ローテ落ちの影響", "主力がどれだけ残るかを「ほぼ無傷」から「崩壊」までの4段階で比較"],
  ["cost", "生成コスト", "デッキ全体の生成に必要なエーテルを4万以下から7万超までの4段階で比較"],
] as const;

export function DeckGuideMedia({ slug }: { slug: string }) {
  if (slug !== "2026-12-12-d054cdc0-c782-4dd4-8359-ba4b1bfa5805") return null;

  return (
    <>
      <section className="min-w-0 space-y-3">
        <h2 className="text-xl font-bold">19デッキのおすすめTier表</h2>
        <p className="text-sm text-muted">画像を選ぶと別タブで拡大できます。デッキ名と評価は本文の早見表でも確認できます。</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {charts.map(([key, label, alt]) => {
            const src = `/report-media/2026-12-12/${key}.webp`;
            return (
              <a key={key} className="group block min-w-0 space-y-2 rounded-md" href={src} target="_blank" rel="noopener noreferrer">
                <h3 className="font-bold group-hover:underline">{label}</h3>
                <Image className="h-auto w-full rounded-md" src={src} width={1920} height={1080} alt={alt} unoptimized />
              </a>
            );
          })}
        </div>
      </section>
      <section className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold">動画で見るデッキの選び方</h2>
          <a className="text-sm font-semibold underline" href="https://youtu.be/Toli6LMpV08" target="_blank" rel="noopener noreferrer">YouTubeで開く</a>
        </div>
        <iframe
          className="aspect-video w-full rounded-md border-0"
          title="ゆっきーずんだch｜強さ・ローテ落ち・生成コストで選ぶおすすめデッキ"
          src="https://www.youtube-nocookie.com/embed/Toli6LMpV08"
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </section>
    </>
  );
}
