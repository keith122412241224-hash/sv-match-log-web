import { CardText } from "@/components/cards/CardText";
import { guideSlug } from "@/lib/report-media";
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

const video = "https://youtu.be/Toli6LMpV08";
const chapters = [
  ["ニュートラル", 176, "「達筆の怪異」を使うテンポエルフやアグロナイトメアに影響があります。「大遊戯世界」も抜けるので、コンボエルフはクラス専用カードとあわせて見直したいところです。"],
  ["エルフ", 212, "コンボエルフは「ミロク」の進化でPPを2回復し、そこからさらにカードを使う動きが強みでした。「大遊戯世界」と一緒に抜けるのは大きな痛手です。テンポエルフは「ローフラッド」も失います。"],
  ["ロイヤル", 259, "海賊ロイヤルは「栄耀なる麗金花」と「麗金花・ウンケイ」が抜けると、手札を補充しながら長く戦うのが難しくなります。今から作るなら影響が小さい証拠ロイヤルを選びます。"],
  ["ウィッチ", 312, "「リンクル」と「アラ」が抜ける影響は、スペルウィッチやスペルキマイラなどに出ます。実験体ウィッチは軸になるカードが残り、秘術ウィッチもほぼ無傷です。"],
  ["ドラゴン", 347, "ランプドラゴンは序盤を守る「怠惰なる波揺花」、PPを増やせる「ユウベ」、回復にも打点にも使える「イランツァ」を失います。この3枚の代わりを探す必要があります。"],
  ["ナイトメア", 417, "「シャクドウ」や「ミルティオ」を軸にしたデッキは主役が抜けます。アグロ型は「残虐の炸裂」も失うので、僕なら主力の残るミッドレンジナイトメアを選びます。"],
  ["ビショップ", 449, "動画の兎ビショップは、今回のローテ落ちで使えなくなるカードが0枚でした。一方、クキシロビショップは「クキシロ」自身が抜けます。同じ4万エーテル以内でも、おすすめ度が分かれる理由です。"],
  ["ネメシス", 480, "「イマリ」と「誠心なる尽小花」が抜ける影響は複数のデッキに及びます。この2枚がなくても戦えると見ている融合ネメシスを、AFネメシスより優先します。"],
] as const;

function Chapter({ name, seconds }: { name: string; seconds: number }) {
  const time = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  return <a className="inline-block py-1 text-sm font-semibold underline" href={video + "?t=" + seconds}
    target="_blank" rel="noopener noreferrer">{name} {time}</a>;
}

// From the original guide only use the four editorial grades. Never render a weekly
// snapshot, even if the stored copy is reformatted or the text index is removed.
function gradeIndex(overview: string) {
  const sections = overview.replace(/\r\n/g, "\n").split(/\n+■ /);
  const section = sections.find(p => p.startsWith("おすすめTier表｜19デッキ早見表"));
  if (!section) return null;
  const rows = section.split(/\n{2,}/).filter(p => /^【[SABC]】/.test(p));
  if (rows.length !== 4 || !rows.every((p,i) => p.startsWith("【" + "SABC"[i] + "】"))) return null;
  return <details className="rounded-md border p-4 text-sm leading-7">
    <summary className="cursor-pointer font-semibold">19デッキの評価を文字で見る</summary>
    <p className="mt-3">各デッキ名の右に、強さ・流行度、ローテ落ちの影響、生成コスト（エーテル）の順で記載しています。</p>
    {rows.map(row => <p key={row[1]} className="mt-3 whitespace-pre-line">{row}</p>)}
  </details>;
}

export function renderDeckGuide(slug: string, overview: string) {
  if (slug !== guideSlug) return null;

  return <article className="grid min-w-0 gap-7 break-words leading-7">
    <section className="min-w-0 space-y-4">
      <h2 className="text-xl font-bold">今作るなら、この3デッキ</h2>
      <p>僕が今回おすすめ度をSにしたのは、兎ビショップ、実験体ウィッチ、ミッドレンジナイトメアです。3つとも今の環境で強く、次のローテ落ちでも主力のほとんどが残ります。</p>
      <p>始めたばかりなら、まずは<strong>兎ビショップか実験体ウィッチ</strong>を選びます。ミッドレンジナイトメアは一から組むと7万エーテルを超えるので、ナイトメアのカードが揃っている方に特におすすめです。</p>
      <Chart name="recommendations" />
      {gradeIndex(overview)}
    </section>
    <section className="min-w-0 space-y-4">
      <h2 className="text-xl font-bold">強さ・流行度がSでも、コンボエルフをBにした理由</h2>
      <p>強さと流行度だけで選ぶと、先ほどの3デッキにコンボエルフを加えた4つがSです。コンボエルフをすでに持っているなら、今の環境でぜひ使いたいデッキです。</p>
      <Chart name="strength" />
      <p>ただ、一から組むと6万エーテルを超えます。しかも「<CardText>ミロク</CardText>」の進化でPPを回復してコンボを伸ばす動きが、次のローテ落ちでできなくなります。これからエーテルを使うなら、この差が気になります。</p>
    </section>
    <section className="min-w-0 space-y-4">
      <h2 className="text-xl font-bold">ローテ落ちで、どの動きができなくなる？</h2>
      <p>主力がほとんど残るデッキは「ほぼ無傷」、一部の動きが変わるなら「軽傷」。主力の代わりを探す必要があれば「重傷」、勝ち筋そのものが抜ける場合は「崩壊」としました。</p>
      <Chart name="rotation" />
      <p>たとえば兎ビショップとクキシロビショップ。どちらも安く組めますが、動画の兎ビショップで落ちるカードは0枚。クキシロビショップはデッキの中心になる「<CardText>クキシロ</CardText>」が抜けます。</p>
      <h3 className="text-lg font-bold">クラス別に見る主な変更点</h3>
      <div className="divide-y rounded-md border px-4">
        {chapters.map(([name, seconds, text]) => <details key={name} className="py-3">
          <summary className="cursor-pointer font-semibold">{name}</summary>
          <p className="mt-2"><CardText>{text}</CardText></p>
          <Chapter name="動画で見る" seconds={seconds} />
        </details>)}
      </div>
    </section>
    <section className="min-w-0 space-y-4">
      <h2 className="text-xl font-bold">生成コストは手持ちのカードで変わる</h2>
      <p>動画では、デッキ全体の生成コストを4万以下、4万超〜6万、6万超〜7万、7万超の4段階に分けました。兎ビショップと実験体ウィッチは、どちらも4万エーテル以内です。</p>
      <Chart name="cost" />
      <p>今回の中で最も高かったのは、約8万5,000エーテルのランプドラゴンです。序盤の守り、PPを増やす手段、終盤の回復と打点に関わるカードがまとめて抜けるので、今から一式を作る優先度はBとしました。</p>
      <p>最後に、気になるデッキをゲーム内で仮組みしてみてください。ミッドレンジナイトメアの主要カードが手元にあるなら、足りないカードを作る費用は兎ビショップより安く済むかもしれません。</p>
    </section>
    <section className="min-w-0 space-y-3">
      <h2 className="text-xl font-bold">動画で見るデッキの選び方</h2>
      <iframe className="aspect-video w-full rounded-md border-0"
        title="ゆっきーずんだch｜強さ・ローテ落ち・生成コストで選ぶおすすめデッキ"
        src="https://www.youtube-nocookie.com/embed/Toli6LMpV08" loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <a className="text-sm font-semibold underline" href={video} target="_blank" rel="noopener noreferrer">YouTubeで開く</a>
        <Chapter name="おすすめ3選" seconds={55} /><Chapter name="強さ・流行度" seconds={82} />
        <Chapter name="ローテ落ち" seconds={124} /><Chapter name="生成コスト" seconds={540} />
      </div>
      <p className="text-sm text-muted">ゆっきーが12月12日時点の構築で評価しました。採用カードや新弾の内容によって、おすすめ度は変わります。</p>
    </section>
  </article>;
}
