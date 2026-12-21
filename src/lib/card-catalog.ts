import issued from "@/data/card-index.json";
import announced from "@/data/card-previews.json";
import type { SearchCard } from "./card-search";

// The full Portal snapshot and image archives must stay in lockstep. Previews
// use the official IDs but are retired individually when that snapshot catches up.
export function mergePreviews(published: SearchCard[], previews: SearchCard[]): SearchCard[] {
  const ids = new Set(published.map(c => c.id));
  const cards = published.slice();
  for (const card of previews) {
    if (ids.has(card.id)) continue;
    ids.add(card.id);
    cards.push({ ...card, preview: true, rotation: false });
  }
  return cards;
}

export const catalog = {
  asOf: issued.asOf,
  packs: { ...announced.packs, ...issued.packs },
  cards: mergePreviews(issued.cards, announced.cards),
};

export const previewSource = "https://shadowverse-wb.com/ja/cards/pack/winterfest-wonders/";
export const previewDate = announced.asOf;
export const previewRelease = "12月24日メンテナンス後に実装予定";

export function cardImagePath(card: SearchCard) {
  return (card.preview ? "/card-previews/" : "/card-images/") + card.id + ".webp";
}

// Never change the legal card text on a timer. A new Portal snapshot supersedes
// the announcement as soon as the published ability differs from the old one.
const knightUpdate = {
  before: "【守護】\nこれの攻撃力か体力が場で+されたとき、自分のリーダーを1回復。",
  after: "【守護】\nこれの攻撃力か体力が場で+されたとき、自分のターンごとに1回、自分のリーダーを1回復。",
  source: "https://shadowverse-wb.com/ja/news/detail/?id=01M9HVRAVJDPZFZDZJFF4HRNRV",
};

export function announcedChange(card: SearchCard) {
  return card.id === 10361120 && card.ability === knightUpdate.before ? knightUpdate : null;
}
