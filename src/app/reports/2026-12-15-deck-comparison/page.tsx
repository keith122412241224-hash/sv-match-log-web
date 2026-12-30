import { CardText } from "@/components/cards/CardText";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { deckComparison } from "@/lib/deck-comparison";
import { memberReportLinks } from "@/lib/member-reports";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { ReportXLink } from "../ReportXLink";

const src = (key: string) => key === "cover" ? deckComparison.cover : `/report-media/2026-12-15/${key}.webp`;
const descriptions = {
  cover: "2,214戦を分析！ 兎ビショップ・実験体ウィッチ・ミッドレンジナイトメアを比較",
  rates: "能力調整後と12月14日時点の直近7日間の勝率。兎ビショップは55.2％、直近では66.9％",
  encounters: "動画の遭遇率上位5デッキ。最多はランプドラゴンの17.3％、上位5つの合計は56.5％",
  matchups: "ミラーを除く上位対面の勝率。兎ビショップ63.0％、実験体ウィッチ45.5％、ミッドレンジナイトメア55.0％",
  deck: "兎ビショップの40枚とデッキ用QRコード。フォロワー29枚、スペル6枚、アミュレット5枚、生成コスト29,190エーテル",
};

function Slide({ name }: { name: keyof typeof descriptions }) {
  return (
    <a className="block rounded-md" href={src(name)} target="_blank" rel="noopener noreferrer">
      <Image className="h-auto w-full rounded-md" src={src(name)} width={1920} height={1080}
        alt={descriptions[name]} unoptimized loading={name === "cover" ? "eager" : "lazy"} />
      {name !== "cover" && <span className="mt-1 block text-right text-sm text-muted underline">画像を拡大する（別タブ）</span>}
    </a>
  );
}

const video = "-3LUwCS04VQ";
function Video() {
  return (
    <div className="space-y-2">
      <iframe className="aspect-video w-full rounded-md border-0" title="ゆっきーずんだch｜今作るべきS評価の3デッキを徹底比較"
        src={`https://www.youtube-nocookie.com/embed/${video}`} loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      <div className="flex flex-wrap gap-x-4 gap-y-3 text-sm font-semibold underline">
        {([["YouTubeで開く", 0], ["兎 0:56", 56], ["実験体 1:34", 94], ["ミッドレンジ 2:45", 165], ["対面比較 6:19", 379]] as const)
          .map(([label, start]) => <a key={start} href={`https://youtu.be/${video}${start ? "?t=" + start : ""}`}
            target="_blank" rel="noopener noreferrer">{label}</a>)}
      </div>
    </div>
  );
}

const { path, title, summary, date } = deckComparison;
const meta = publicPageMetadata(path, title + "｜SV Match Log", summary);
const images = [{ url: src("cover"), width: 1920, height: 1080, alt: descriptions.cover }];
export const metadata: Metadata = {
  ...meta,
  openGraph: { ...meta.openGraph, type: "article", images },
  twitter: { card: "summary_large_image", title, description: summary, images },
};

export default async function DeckComparisonPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  return (
    <PublicEnvironmentPage title={title} description={summary} related="/meta">
      {query.tab === "reports" && <Link prefetch={false} className="w-fit text-sm font-semibold underline"
        href={memberReportLinks(query).archive}>環境レポート一覧に戻る</Link>}
      <article className="grid min-w-0 gap-7 break-words">
        <p className="text-sm text-muted"><time dateTime={date}>2026年12月15日</time> ／ ゆっきー ／ ニーゲルヘリア神殺事件（11/26能力調整後）</p>
        <section className="min-w-0 space-y-4 leading-7">
          <Slide name="cover" />
          <p>手持ちは3万エーテル。ランプドラゴンには勝ちたいけれど、新弾前に使い切っていいのか迷う。一から組むなら、僕は兎ビショップを選びます。今回の40枚は29,190エーテルで、次にローテ落ちするカードが1枚もありません。</p>
          <Link prefetch={false} className="inline-block text-sm font-semibold underline" href="/reports/2026-12-12-d054cdc0-c782-4dd4-8359-ba4b1bfa5805">前回のおすすめTier表を見る</Link>
          <p>前回のおすすめTier表でSに選んだのは、兎ビショップ、実験体ウィッチ、ミッドレンジナイトメア。ランプドラゴンによく当たるから対策したい、という方には3つとも候補になります。</p>
          <p>でも、ランプの次に秘術ウィッチを引いたらどうでしょう。今回の3デッキで、この両方に勝ち越したのは兎ビショップだけでした。</p>
          <p>この記事では、11月26日の能力調整後から12月14日の動画収録時点までにSV Match Logへ登録された2,214戦を扱います。「直近7日間」も収録時点が基準です。</p>
        </section>
        <section className="min-w-0 space-y-4 leading-7">
          <h2 className="text-xl font-bold">動画の「勝率66.9％」はどの期間？</h2>
          <p>11月26日の調整後から収録までの全期間では、ミッドレンジナイトメアが56.3％で3デッキの首位。兎ビショップは55.2％、実験体ウィッチは48.8％でした。</p>
          <p>収録時点の直近7日間に絞ると、兎ビショップが66.9％で首位に。ミッドレンジナイトメアは55.2％、実験体ウィッチは52.8％でした。</p>
          <Slide name="rates" />
          <p>デッキごとに、この7日間で最も多く戦績を登録した人を1人ずつ除いてみると、兎は65.7％、ミッドレンジナイトメアは63.8％、実験体は51.9％。特にミッドレンジナイトメアは、誰の戦績を含めるかで結果が大きく動きました。これでプレイヤーの実力差や登録の偏りがすべて消えるわけではありません。</p>
        </section>
        <section className="min-w-0 space-y-4 leading-7">
          <h2 className="text-xl font-bold">よく当たる相手を5つに絞る</h2>
          <p>動画の遭遇率上位はランプドラゴン、ミッドレンジナイトメア、実験体ウィッチ、秘術ウィッチ、兎ビショップ。表示値を足すと、この5デッキで対戦相手の56.5％を占めます。</p>
          <Slide name="encounters" />
          <p>最も多いランプドラゴンは17.3％。およそ6戦に1回です。では、ランプに勝てそうなデッキを選ぶだけで十分でしょうか。</p>
        </section>
        <section className="min-w-0 space-y-4 leading-7">
          <h2 className="text-xl font-bold">ランプ戦で迷ったら、秘術ウィッチ戦を見る</h2>
          <p>対面ごとの試合数をできるだけ確保するため、ここでは能力調整後から12月14日の収録時点までの全期間で比べます。</p>
          <p>対ランプドラゴンは兎ビショップが67.9％、ミッドレンジナイトメアが65.1％、実験体ウィッチが58.0％。3デッキとも勝ち越しです。すでにミッドレンジナイトメアを使っていて、悩みがランプ戦だけなら、僕は急いで乗り換えません。</p>
          <p>一方、約10戦に1回当たる秘術ウィッチには、兎が68.8％、ミッドレンジナイトメアが46.5％、実験体が41.5％。ランプと秘術の両方を意識すると、兎を選ぶ理由が見えてきます。</p>
          <Slide name="matchups" />
          <p>さらに兎は、ミッドレンジナイトメアに55.0％、実験体ウィッチに63.0％。上位5デッキからミラーを除いた4対面すべてで勝ち越しました。各対面の試合数で重み付けした合計勝率は、兎が63.0％、ミッドレンジナイトメアが55.0％、実験体が45.5％です。</p>
        </section>
        <section className="min-w-0 space-y-4 leading-7">
          <h2 className="text-xl font-bold">29,190エーテルで組める兎ビショップの40枚</h2>
          <p>紹介した構築を一から作ると29,190エーテル。3万エーテルの予算なら、810エーテル残ります。次のローテーションで使えなくなるカードは、この40枚にはありません。構築の右上にあるQRコードもご利用ください。</p>
          <Slide name="deck" />
          <p>ただし、勝率はデッキタイプごとの集計です。画像と同じ40枚だけで出した成績ではありません。</p>
        </section>
        <section className="min-w-0 space-y-4 leading-7">
          <h2 className="text-xl font-bold">手持ち次第で変わる、実験体とミッドレンジの選び方</h2>
          <p><CardText>実験体ウィッチは38,940エーテル。今回の構築では次のローテーションで「大遊戯世界」3枚が抜けます。すでにウィッチのカードが揃っているなら、僕は「知恵の輝き」を増やす形から試します。</CardText></p>
          <p>ミッドレンジナイトメアは72,610エーテル。ゼロから組むと最も高額ですが、今回の構築で次のローテ落ちに該当するカードは0枚です。主要カードを持っている方なら、追加で必要なエーテルは3つの中で一番少なく済むかもしれません。</p>
          <p>迷ったら、候補のデッキをゲーム内で仮組みして、足りないカードの生成費用を比べてみてください。新弾で対戦相手の顔ぶれも変わります。すぐに使う予定がなければ、新カードを見てから決めるのもありです。</p>
        </section>
        <section className="min-w-0 space-y-4 leading-7">
          <h2 className="text-xl font-bold">動画で3デッキの構築を見比べる</h2>
          <p>ゆっきーずんだchの解説動画です。兎ビショップは0:56、実験体ウィッチは1:34、ミッドレンジナイトメアは2:45から紹介しています。対面別の比較は6:19からです。</p>
          <Video />
        </section>
        <footer className="space-y-2 border-t pt-4 text-sm leading-7 text-muted">
          <h2 className="text-lg font-bold text-ink">集計について</h2>
          <p>SV Match Logに登録された戦績をデッキタイプごとに集計しました。集計全体の2,214戦のうち、各対面の試合数には限りがあります。登録する方のプレイ傾向や試合数によって結果は変わり、ゲーム全体の勝率とは異なります。</p>
          <a className="inline-block font-semibold underline" href="https://note.com/yuki_svwb/n/n66bb43b5d733" target="_blank" rel="noopener noreferrer">ゆっきーのnoteで3デッキの比較を読む</a>
        </footer>
      </article>
      <ReportXLink />
    </PublicEnvironmentPage>
  );
}
