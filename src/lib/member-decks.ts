export type BuildCard = { id: number; count: number };
export type MemberBuild = {
  id: string;
  archetype_id: string;
  name: string;
  archived: boolean;
  revision: string | null;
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
  | { ok: false; message: string; conflict?: MemberDeckState };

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

// Card order is presentation only. A reorder must not turn an untouched recipe
// into a write when the member only changed the build name or photo.
export function sameBuildCards(a: BuildCard[], b: BuildCard[]): boolean {
  if (a.length !== b.length) return false;
  const counts = new Map(a.map(card => [card.id, card.count]));
  return b.every(card => counts.get(card.id) === card.count);
}

export function buildEditForm(archetypeId: string, build: MemberBuild | undefined,
  name: string, cards: BuildCard[], photo: File | null | undefined) {
  const form = new FormData();
  form.set("archetype_id", archetypeId);
  if (build) {
    form.set("id", build.id);
    if (build.revision) form.set("revision", build.revision);
  }
  // A rolled-back server expects "name" and assumes omitted cards mean [].
  // Make partial updates unrecognizable to it, rather than clearing cards.
  if (!build) form.set("name", name.trim());
  else if (name.trim() !== build.name) form.set("edited_name", name.trim());
  if (!build || !sameBuildCards(cards, build.cards)) form.set("cards", JSON.stringify(cards));
  if (photo) form.set("image", photo);
  if (photo === null && build?.has_image) form.set("remove_image", "1");
  return form;
}
