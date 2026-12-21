import { SHADOWVERSE_CLASSES } from "@/lib/constants";

export type CardAbilities = { ability: string; evolvedAbility: string | null };
type CardStats = { cost: number; atk: number; life: number };

export type SearchCard = CardAbilities & CardStats & {
  id: number; name: string; reading: string; leader: number; kind: number;
  rarity: number; pack: number; rotation: boolean; token: boolean;
  tribes: string[]; keywords: string[]; starter: (CardAbilities & CardStats) | null;
  preview?: boolean; crest?: string | null;
};

export const leaders = ["ニュートラル", ...SHADOWVERSE_CLASSES];
export const kinds = ["", "フォロワー", "スペル", "アミュレット"];
export const rarities = ["", "ブロンズ", "シルバー", "ゴールド", "レジェンド"];
export const defaults = {
  query: "", leader: "", cost: "", kind: "", rarity: "", pack: "", tribe: "",
  tokens: false, rotation: false, previews: false, order: "new"
};
export type CardFilters = typeof defaults;
export const pageSize = 24;
export const officialList = "https://shadowverse-wb.com/ja/deck/cardslist/";
export const officialCard = (id: number) => officialList + "card/?card_id=" + id;

// NFKC folds half-width katakana and full-width Latin letters. Preserve the
// long vowel mark while ignoring separators in card names.
const fold = (s: string) => s.normalize("NFKC").toLowerCase()
  .replace(/[ァ-ヶ]/g, k => String.fromCharCode(k.charCodeAt(0) - 96))
  .replace(/[・･\s/／,、.。&＆「」『』《》:：\-]/g, "");

export function indexCards(cards: SearchCard[], packs: Record<string, string>) {
  return cards.map(card => {
    const titles = [card.name, card.reading].map(fold);
    const terms = [...titles, leaders[card.leader], kinds[card.kind], rarities[card.rarity],
      packs[card.pack], ...card.tribes, ...card.keywords].map(fold);
    if (card.keywords.includes("引く")) terms.push(fold("ドロー"));
    return { card, titles, terms };
  });
}

export function searchCards(index: ReturnType<typeof indexCards>, filters: CardFilters) {
  const { query, leader, cost, kind, rarity, tribe, pack, tokens, rotation, order } = filters;
  const words = query.trim().split(/\s+/).map(fold).filter(Boolean);
  const matches = index.filter(({ card: c, terms }) =>
    (tokens || !c.token) && (!rotation || c.rotation) && (!filters.previews || c.preview) &&
    (!leader || c.leader === Number(leader)) &&
    (!cost || (cost === "10" ? c.cost >= 10 : c.cost === Number(cost))) &&
    (!kind || c.kind === Number(kind)) && (!rarity || c.rarity === Number(rarity)) &&
    (!pack || c.pack === Number(pack)) && (!tribe || c.tribes.includes(tribe)) &&
    words.every(word => terms.some(term => term.includes(word))));
  const byName = new Intl.Collator("ja", { numeric: true });
  const titleMatch = (row: typeof index[number]) =>
    words.length > 0 && words.every(word => row.titles.some(title => title.includes(word)));
  return matches.sort((a, b) => {
    const x = a.card, y = b.card;
    if (order === "name") return byName.compare(x.reading || x.name, y.reading || y.name) || x.id - y.id;
    if (order === "low" || order === "high") {
      const costOrder = order === "low" ? x.cost - y.cost : y.cost - x.cost;
      if (costOrder) return costOrder;
    }
    return Number(titleMatch(b)) - Number(titleMatch(a)) || Number(x.token) - Number(y.token) ||
      y.pack - x.pack || y.rarity - x.rarity || x.leader - y.leader || x.cost - y.cost || x.id - y.id;
  }).map(row => row.card);
}
