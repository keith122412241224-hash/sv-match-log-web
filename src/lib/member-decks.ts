export type BuildCard = { id: number; count: number };
export type MemberBuild = {
  id: string;
  archetype_id: string;
  name: string;
  archived: boolean;
  cards: BuildCard[];
  has_image: boolean;
};
export type MemberDeckState = {
  favorites: string[];
  builds: MemberBuild[];
  active: Record<string, string | null>;
  inactiveDecks?: { id: string; name: string; class_name: string }[];
  unavailable?: boolean;
};
export type DeckChangeResult =
  | { ok: true; state: MemberDeckState; buildId?: string }
  | { ok: false; message: string };

export const isDeckUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);

export function parseBuildCards(raw: unknown): BuildCard[] | null {
  if (!Array.isArray(raw) || raw.length > 40) return null;
  const seen = new Set<number>();
  let total = 0;
  const cards: BuildCard[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") return null;
    const { id, count } = entry;
    if (!Number.isSafeInteger(id) || id <= 0 || seen.has(id) ||
        !Number.isInteger(count) || count < 1 || count > 3) return null;
    total += count;
    if (total > 40) return null;
    seen.add(id);
    cards.push({ id, count });
  }
  return cards;
}
