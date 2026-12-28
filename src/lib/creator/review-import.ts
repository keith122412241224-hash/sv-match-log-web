import { newTierDocument, parseTierDocument, REVIEW_ICON_PREFIX, type CreatorImage, type TierDocument } from "./model";
import { parseCorrelation, type CorrelationDocument } from "./correlation";
import type { reviewSource } from "./review-source";
import { reviewGraph } from "./review-graph";

export type ReviewSource = ReturnType<typeof reviewSource>;
export type ReviewOptions = {
  filter: "all" | "5" | "8" | "10" | "topTiers" | "custom";
  selected: string[];
  strongOnly: boolean;
};
export type ReviewResult = { images: CreatorImage[] } & (
  { kind: "tier"; document: TierDocument } | { kind: "correlation"; document: CorrelationDocument }
);

export function selectedDecks(source: ReviewSource, options: ReviewOptions) {
  switch (options.filter) {
    case "all": return source.decks;
    case "topTiers": return source.decks.filter(d => d.tier === 1 || d.tier === 2);
    case "custom": return source.decks.filter(d => options.selected.includes(d.deckId));
    default:
      return [...source.decks].sort((a, b) => (b.encounterRate ?? -1) - (a.encounterRate ?? -1)
        || a.deckId.localeCompare(b.deckId)).slice(0, Number(options.filter));
  }
}

export function createReviewDraft(source: ReviewSource, options: ReviewOptions, kind: ReviewResult["kind"]): ReviewResult {
  const decks = kind === "tier" ? source.decks : selectedDecks(source, options);
  if (!decks.length || (kind === "correlation" && decks.length < 2)) throw Error("作成に必要なデッキが不足しています。");
  if (decks.length > 100) throw Error("一度に作成できるデッキは100件までです。");
  const date = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date(source.asOf));
  const title = `${source.environmentName.slice(0, 92)}　${kind === "tier" ? "Tier表" : "相関図"}（${date}）`;
  const images: CreatorImage[] = decks.map(d => ({
    id: crypto.randomUUID(), name: REVIEW_ICON_PREFIX + d.name, archetype_id: d.deckId,
    reviewIcon: { card: d.card, className: d.className }, revision: 1, object_path: "", updated_at: source.asOf
  }));
  const entries = decks.map((d, i) => ({ ...d, imageId: images[i].id }));
  if (kind === "tier") {
    const base = newTierDocument();
    const rows = base.rows.map((row, index) => ({
      ...row, name: "Tier " + (index + 1),
      imageIds: entries.filter(d => (d.tier ?? 5) === index + 1).map(d => d.imageId)
    }));
    return { kind, document: parseTierDocument({ ...base, title, rows }), images };
  }
  const document = parseCorrelation(reviewGraph(title, entries, source.pairs, options.strongOnly));
  return { kind, document, images };
}

// Draft-only references are resolved once the user explicitly saves. Manual
// images and the IDs of Tier rows, graph nodes and arrows keep their identity.
export async function resolveReviewImages(images: CreatorImage[], used: string[],
  request: (data: Record<string, unknown>) => Promise<{images: CreatorImage[]}>) {
  const ids = new Set(used);
  const referenced = images.filter(image => ids.has(image.id));
  const drafts = referenced.filter(image => image.reviewIcon);
  const resolved = new Map<string, CreatorImage>();
  if (drafts.length) {
    const portraits = drafts.map(image => ({ deckId: image.archetype_id, card: image.reviewIcon!.card }));
    const result = await request({ action: "save-review-portraits", portraits });
    for (const image of drafts) {
      const match = result.images.find(saved => saved.archetype_id === image.archetype_id);
      if (!match) throw Error("アイコンを登録できませんでした。作品をもう一度保存してください。");
      resolved.set(image.id, match);
    }
  }
  return {
    images: referenced.map(image => resolved.get(image.id) ?? image),
    id: (id: string) => resolved.get(id)?.id ?? id,
    replaced: resolved.size > 0
  };
}
