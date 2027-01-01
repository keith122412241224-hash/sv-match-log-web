import { currentDeckName } from "./deck-names";
import { deckPortrait } from "./deck-portraits";

// Slugs remain stable if the representative card or Tier changes.
export const guideSlugs = {
  コンボエルフ: "combo-elf",
  テンポエルフ: "tempo-elf",
  証拠ロイヤル: "evidence-royal",
  海賊ロイヤル: "pirate-royal",
  連携ロイヤル: "rally-royal",
  エンハンスロイヤル: "enhance-royal",
  実験体ウィッチ: "experiment-witch",
  秘術ウィッチ: "earth-rite-witch",
  スペルウィッチ: "spell-witch",
  魔手ウィッチ: "magic-hand-witch",
  ランプドラゴン: "ramp-dragon",
  ほーちゃんドラゴン: "ho-chan-dragon",
  フェイスドラゴン: "face-dragon",
  ミッドレンジナイトメア: "midrange-nightmare",
  アグロナイトメア: "aggro-nightmare",
  リアニメイトナイトメア: "reanimate-nightmare",
  シャクドウナイトメア: "shakudo-nightmare",
  ミルティオナイトメア: "miltio-nightmare",
  兎ビショップ: "rabbit-bishop",
  エイラビショップ: "eila-bishop",
  監獄ビショップ: "prison-bishop",
  クキシロビショップ: "kukishiro-bishop",
  アミュレットビショップ: "amulet-bishop",
  消滅ビショップ: "banish-bishop",
  N人形ネメシス: "puppet-nemesis",
  融合ネメシス: "fusion-nemesis",
  融合AFネメシス: "fusion-artifact-nemesis",
  人形AFネメシス: "artifact-nemesis",
  ハイランダーネメシス: "highlander-nemesis",
} as const;

export type GuideName = keyof typeof guideSlugs;
export const guideNames = Object.keys(guideSlugs) as GuideName[];

export function guideHref(deck: { name: string; className?: string | null }) {
  const name = currentDeckName(deck.name, deck.className);
  if (!Object.hasOwn(guideSlugs, name) || !deckPortrait(name, deck.className)) return null;
  return "/deck-guides/" + guideSlugs[name as GuideName];
}
