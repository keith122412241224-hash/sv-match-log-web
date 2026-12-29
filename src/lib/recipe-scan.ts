import { catalog } from "./card-catalog";
import { leaders } from "./card-search";
import { parseBuildCards, type BuildCard } from "./member-decks";
import type { MissedSlot } from "./recipe-art";

export type Detection = { source: "qr" | "art"; cards: BuildCard[]; missing: MissedSlot[] };
export type ScanResult =
  | (Detection & { total: number; names: string[] })
  | { source: "error"; message: string };

const cardsById = new Map(catalog.cards.filter(card => !card.token).map(card => [card.id, card]));

export const referenceIds = new Set(cardsById.keys());

export function checkRecipe(source: "qr" | "art", items: BuildCard[], deckClass: string, missing: MissedSlot[] = []): ScanResult {
  const cards = parseBuildCards(items);
  if (!cards?.length || cards.some(item => !cardsById.has(item.id))) {
    return { source: "error", message: "採用カードを特定できませんでした。QRコードを含むゲームの元画像をお試しください。" };
  }
  const total = cards.reduce((sum, item) => sum + item.count, 0);
  if (source === "qr" && total !== 40) {
    return { source: "error", message: "QRコードから40枚を読み取れませんでした。" };
  }
  for (const item of cards) {
    const leader = cardsById.get(item.id)!.leader;
    if (leader !== 0 && leaders[leader] !== deckClass) {
      return { source: "error", message: deckClass + "以外のクラスのカードが含まれています。デッキと画像をご確認ください。" };
    }
  }
  cards.sort((a, b) => cardsById.get(a.id)!.cost - cardsById.get(b.id)!.cost || a.id - b.id);
  return { source, cards, total, missing, names: cards.map(c => cardsById.get(c.id)!.name) };
}
