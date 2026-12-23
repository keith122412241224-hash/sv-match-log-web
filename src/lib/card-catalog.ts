import issued from "@/data/card-index.json";
import type { SearchCard } from "./card-search";

export const catalog: { asOf: string; packs: Record<string, string>; cards: SearchCard[] } = issued;

export function cardImagePath(card: SearchCard) {
  return "/card-images/" + card.id + ".webp";
}
