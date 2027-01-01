import { withCurrentDeckName } from "@/lib/deck-names";
import { deckPortrait } from "@/lib/deck-portraits";
import type { DisplayPublication } from "@/lib/environment-review/publication";
import { displayTierRows } from "@/lib/environment-review/tier-rows";

// Match the judgment and the observed figures from the same confirmed edition.
// Never expose research, contributor details or unpublished draft fields.
export function reviewSource(publication: DisplayPublication) {
  const { snapshot, evaluation } = publication.payload;
  const names = new Map(snapshot.decks.map(d => [d.deckId, d]));
  const { tierRows } = displayTierRows(evaluation.decks, names);
  const decks = tierRows.map(({ deckId, tier }) => {
    const { name, className, encounterRate } = withCurrentDeckName(names.get(deckId)!);
    return { deckId, name, className, tier, encounterRate, card: deckPortrait(name, className)?.card ?? null };
  });
  const ids = new Set(decks.map(d => d.deckId));
  const measured = new Map((snapshot.pairs ?? []).map(p => [p.a + "/" + p.b, p]));
  const pairs = evaluation.pairs.filter(p => ids.has(p.a) && ids.has(p.b)).map(({ a, b, rating }) => {
    const row = measured.get(a + "/" + b) ?? measured.get(b + "/" + a);
    const count = row?.count ?? 0;
    // Keep full precision from the perspective of a until arrow direction is known.
    const winRate = !count || row?.winRate == null ? null : row.a === a ? row.winRate : 100 - row.winRate;
    return { a, b, rating, count, winRate };
  });
  return { environmentName: snapshot.environmentName, asOf: publication.as_of, runId: publication.run_id, decks, pairs };
}
