import { deckPortrait } from "@/lib/deck-portraits";
import type { DisplayPublication } from "@/lib/environment-review/publication";
import { displayTierRows } from "@/lib/environment-review/tier-rows";

// A single confirmed edition is the source for both editors. No measured
// matchups, research, contributor details or unpublished draft fields.
export function reviewSource(publication: DisplayPublication) {
  const { snapshot, evaluation } = publication.payload;
  const names = new Map(snapshot.decks.map(d => [d.deckId, d]));
  const { tierRows } = displayTierRows(evaluation.decks, names);
  const decks = tierRows.map(({ deckId, tier }) => {
    const { name, className, encounterRate } = names.get(deckId)!;
    return { deckId, name, className, tier, encounterRate, card: deckPortrait(name, className)?.card ?? null };
  });
  const ids = new Set(decks.map(d => d.deckId));
  const pairs = evaluation.pairs.filter(p => ids.has(p.a) && ids.has(p.b))
    .map(({ a, b, rating }) => ({ a, b, rating }));
  return { environmentName: snapshot.environmentName, asOf: publication.as_of, runId: publication.run_id, decks, pairs };
}
