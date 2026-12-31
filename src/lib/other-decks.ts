import { SHADOWVERSE_CLASSES } from "@/lib/constants";

// These seven catalog names are reserved. Private build names are unrestricted.
export const OTHER_DECK_NAMES: readonly string[] = SHADOWVERSE_CLASSES.map(name => "その他" + name);

export function isOtherDeck(name: string | null | undefined): boolean {
  return typeof name === "string" && OTHER_DECK_NAMES.includes(name);
}

// Stable sort preserves the configured order and the normal first choice.
export function otherDeckLast(a: { name: string }, b: { name: string }) {
  return Number(isOtherDeck(a.name)) - Number(isOtherDeck(b.name));
}
