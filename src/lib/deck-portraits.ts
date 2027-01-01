import { currentDeckName } from "./deck-names";
import type { SHADOWVERSE_CLASSES } from "@/lib/constants";

type ClassName = (typeof SHADOWVERSE_CLASSES)[number];

// Class selection still uses the original emblem. The ring identifies the class
// even when several decks in that class have distinct portraits.
export const deckRing: Record<ClassName, string> = {
  エルフ: "#269664",
  ロイヤル: "#c68a14",
  ウィッチ: "#a464cf",
  ドラゴン: "#db6230",
  ナイトメア: "#c34266",
  ビショップ: "#4089c9",
  ネメシス: "#0ca8b5",
};

// Public rankings expose names only. Match entire catalog names, never fragments
// of user input. Only these fixed card IDs may produce a local asset path.
// Keep inactive archetypes here for past reports and match histories.
const portraits = new Map<string, { leader: ClassName; card: number }>([
  ["コンボエルフ", { leader: "エルフ", card: 10714110 }], // 操嵩のアナテマ・ダストデイズ
  ["テンポエルフ", { leader: "エルフ", card: 11014110 }], // 獣言探偵・ノーシェ
  ["証拠ロイヤル", { leader: "ロイヤル", card: 11024110 }], // 表裏探偵・ノー・ライフ
  ["海賊ロイヤル", { leader: "ロイヤル", card: 10924110 }], // 逆行の咎人・バルバロス
  ["連携ロイヤル", { leader: "ロイヤル", card: 10724110 }], // 統音のアナテマ・ギルダリア
  ["エンハンスロイヤル", { leader: "ロイヤル", card: 10624120 }], // 旧き天剣・イドメタ
  ["実験体ウィッチ", { leader: "ウィッチ", card: 10934110 }], // 万術の咎人・セフィー
  ["秘術ウィッチ", { leader: "ウィッチ", card: 11034110 }], // 迷歌探偵・ノインハウエル
  ["スペルウィッチ", { leader: "ウィッチ", card: 10834110 }], // 恩愛の大地・テトラ＆ラティカ
  ["魔手ウィッチ", { leader: "ウィッチ", card: 10634110 }], // 魔恋の慕情・シイム
  ["ランプドラゴン", { leader: "ドラゴン", card: 11044110 }], // 天喰の三悪・ライトオフ
  ["フェイスドラゴン", { leader: "ドラゴン", card: 10944110 }], // 穿孔の咎人・アンテマリア
  ["ほーちゃんドラゴン", { leader: "ドラゴン", card: 11144110 }], // 伝説の鳳凰・ほーちゃん
  ["ミッドレンジナイトメア", { leader: "ナイトメア", card: 11054120 }], // ドゥームズチェンジ・グレモリー
  ["アグロナイトメア", { leader: "ナイトメア", card: 10954120 }], // ガロダートVSゼット
  ["リアニメイトナイトメア", { leader: "ナイトメア", card: 11151110 }], // 雪玉の悪童
  ["シャクドウナイトメア", { leader: "ナイトメア", card: 10554120 }], // 奥夜花・シャクドウ
  ["ミルティオナイトメア", { leader: "ナイトメア", card: 10554110 }], // 充つ《恋人と節制》・ミルティオ＆ルーゼン
  ["監獄ビショップ", { leader: "ビショップ", card: 10903210 }], // 混迷の監獄・アズヴォルト
  ["兎ビショップ", { leader: "ビショップ", card: 11064110 }], // 地害の三悪・ラピッドハット
  ["エイラビショップ", { leader: "ビショップ", card: 11164110 }], // 聖冬の祈り・エイラ
  ["クキシロビショップ", { leader: "ビショップ", card: 10564120 }], // 霧巻花・クキシロ
  ["アミュレットビショップ", { leader: "ビショップ", card: 10664120 }], // 旧き天書・リアントース
  ["消滅ビショップ", { leader: "ビショップ", card: 11064120 }], // 亜教の偶像
  ["N人形ネメシス", { leader: "ネメシス", card: 11174110 }], // ウィンターハート・オーキス＆ツヴァイ
  ["融合ネメシス", { leader: "ネメシス", card: 11074110 }], // 人滅の三悪・ランペイジ
  ["融合AFネメシス", { leader: "ネメシス", card: 10974120 }], // 弾哭の変貌・アイズエデン
  ["人形AFネメシス", { leader: "ネメシス", card: 10774120 }], // 奮励の追走・ミュー
  ["ハイランダーネメシス", { leader: "ネメシス", card: 10974110 }], // 束刃の咎人・カットスロート
]);

export function deckPortrait(name: string, className?: string | null) {
  const portrait = portraits.get(currentDeckName(name.trim(), className));
  if (!portrait || (className && className !== portrait.leader)) return null;
  return portrait;
}

// Only cards with a reviewed, locally installed portrait get a deck association.
export function representativeDeck(id: number) {
  for (const [name, entry] of portraits) if (entry.card === id) return name;
  return undefined;
}
