import Image from "next/image";

const descriptions = {
  strength: "強さ・流行度Sは兎ビショップ、ミッドレンジナイトメア、コンボエルフ、実験体ウィッチ",
  rotation: "ローテ落ちの影響。兎ビショップと実験体ウィッチはほぼ無傷、コンボエルフは重傷",
  cost: "生成コスト。兎ビショップと実験体ウィッチは4万エーテル以下、ミッドレンジナイトメアは7万超",
  recommendations: "今作るべきデッキのおすすめSは兎ビショップ、実験体ウィッチ、ミッドレンジナイトメア",
};

function Chart({ name }: { name: keyof typeof descriptions }) {
  const src = `/report-media/2026-12-12/${name}.webp`;
  return (
    <a className="block rounded-md" href={src} target="_blank" rel="noopener noreferrer">
      <Image className="h-auto w-full rounded-md" src={src} width={1920} height={1080} alt={descriptions[name]} unoptimized />
      <span className="mt-1 block text-right text-sm text-muted underline">画像を拡大する（別タブ）</span>
    </a>
  );
}

export function renderDeckGuide(slug: string, overview: string) {
  if (slug !== "2026-12-12-d054cdc0-c782-4dd4-8359-ba4b1bfa5805") return null;

  // Keep the stored copy authoritative. Fall back to the normal article if its structure changes.
  const sections = overview.replace(/\r\n/g, "\n").trim().split(/\n+■ /);
  const [picks, meta, table, example, notes] = sections;
  if (sections.length !== 5 || !meta.startsWith("724戦から見る、今の対戦環境\n") ||
      !table.startsWith("おすすめTier表｜19デッキ早見表\n") ||
      !example.startsWith("コンボエルフは、強さがSでもおすすめはB\n") ||
      !notes.startsWith("2つのTier表の読み方\n")) return null;

  const [metaTitle, stats, ...ramp] = meta.split(/\n{2,}/);
  const [exampleTitle, ...combo] = example.split(/\n{2,}/);
  const [, ...method] = notes.split(/\n{2,}/);
  const [legend, ...rows] = table.slice(table.indexOf("\n")).trim().split(/\n{2,}/);
  const impact = rows.pop();
  if (!stats || !ramp.length || !combo.length || !method.length || !impact?.startsWith("「ほぼ無傷」") ||
      rows.length !== 4 || !rows.every((row, i) => row.startsWith(`【${"SABC"[i]}】`))) return null;

  return (
    <>
      <section className="min-w-0 space-y-4 leading-7">
        <h2 className="text-xl font-bold">{metaTitle}</h2>
        <p>{stats}</p>
        <h3 className="text-lg font-bold">強さ・流行度｜今の環境で強いのは？</h3>
        <p>今の強さと流行度でSにしたのは、兎ビショップ、ミッドレンジナイトメア、コンボエルフ、実験体ウィッチの4つです。この4つのうち、コンボエルフだけは次のローテ落ちで主力を失います。</p>
        <Chart name="strength" />
      </section>
      <section className="min-w-0 space-y-4 leading-7">
        <h2 className="text-xl font-bold">ローテ落ち｜次の環境でも主力が残るか</h2>
        <p>{impact}</p>
        <Chart name="rotation" />
        <h3 className="text-lg font-bold">{exampleTitle}</h3>
        <p className="whitespace-pre-line">{combo.join("\n\n")}</p>
      </section>
      <section className="min-w-0 space-y-4 leading-7">
        <h2 className="text-xl font-bold">生成コスト｜一から組むと何エーテル必要？</h2>
        <p>兎ビショップと実験体ウィッチは、どちらも一から組んで4万エーテル以内。ミッドレンジナイトメアは7万を超えます。下の表はデッキ全体の生成コストです。手持ちのカードを除いて、あと何エーテル必要かを比べてみてください。</p>
        <Chart name="cost" />
        <p className="whitespace-pre-line">{ramp.join("\n\n")}</p>
      </section>
      <section className="min-w-0 space-y-4 leading-7">
        <h2 className="text-xl font-bold">結論｜今作るならこの3デッキ</h2>
        <p className="whitespace-pre-line">{picks}</p>
        <Chart name="recommendations" />
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-semibold">19デッキの名前と評価を文字で確認する</summary>
          <p className="mt-3 whitespace-pre-line">{[legend, ...rows].join("\n\n")}</p>
        </details>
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
      <section className="space-y-3 leading-7">
        <h2 className="text-xl font-bold">おすすめ度とSV Match Logの環境評価の違い</h2>
        <p className="whitespace-pre-line">{method.join("\n\n").replace("上の早見表", "上のおすすめTier表")}</p>
      </section>
    </>
  );
}
