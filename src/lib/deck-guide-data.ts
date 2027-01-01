import { currentDeckName, mentionsDeck, withCurrentDeckName } from "./deck-names";
import type { currentTiers } from "@/components/environment/PublicTierCard";
import type { ReportSummary } from "./environment-report";
import type { getPublicMatchups } from "./public-matchups";
import type { getPublicMeta, PublicRank } from "./public-meta";
import { matchingMatrix, uniqueOpponent } from "./public-counterpicks";
import { deckPortrait } from "./deck-portraits";
import type { GuideName } from "./deck-guide-paths";

type Tiers = Awaited<ReturnType<typeof currentTiers>>;
type Meta = Awaited<ReturnType<typeof getPublicMeta>>;
type Matrix = Awaited<ReturnType<typeof getPublicMatchups>>;

export function guideTier(name: GuideName, tiers: Tiers) {
  const current = currentDeckName(name);
  const decks = tiers?.decks.filter(deck => currentDeckName(deck.name, deck.className) === current);
  if (decks?.length !== 1 || !deckPortrait(name, decks[0].className)) return null;
  return decks[0].tier;
}

function ranked(rows: PublicRank[], name: string) {
  const current = currentDeckName(name);
  const found = rows.filter(row => currentDeckName(row.name) === current);
  return found.length === 1 ? { rank: rows.indexOf(found[0]) + 1, rate: found[0].rate } : null;
}

// The published rankings roll independently. Never attribute a deck's aggregate
// to one particular 40-card list or infer a rate from a missing ranking.
export function guideStats(name: GuideName, tiers: Tiers, meta: Meta, matchups: Matrix) {
  const conflict = tiers && meta && tiers.environmentName !== meta.environmentName;
  const tier = conflict ? null : guideTier(name, tiers);
  const snapshot = meta?.snapshot;
  const encounter = snapshot && ranked(snapshot.encounters, name);
  const win = snapshot && ranked(snapshot.wins, name);
  const matrix = tier && matchingMatrix(tiers, matchups);
  const me = matrix && uniqueOpponent(matrix, name);
  const rows = matrix && me && deckPortrait(name, me.className)
    ? matrix.decks.flatMap(deck => {
        const rating = matrix.ratings[me.deckId][deck.deckId];
        return deck.deckId === me.deckId || rating == null ? [] : [{ deck: withCurrentDeckName(deck), rating }];
      }).sort((a, b) => b.rating - a.rating)
    : [];
  return {
    environment: meta?.environmentName ?? tiers?.environmentName,
    tier, rows,
    publication: tier && tiers ? { from: tiers.periodStart, to: tiers.periodEnd, date: tiers.publishedAt } : null,
    ranking: snapshot && (encounter || win) ? {
      encounter, win, total: snapshot.totalMatches, from: snapshot.periodStart, to: snapshot.periodEnd
    } : null,
  };
}

export function guideReports(name: GuideName, reports: ReportSummary[], environment?: string) {
  if (!environment) return [];
  return reports.filter(r => r.environment === environment && mentionsDeck(r.title + "\n" + r.summary, name)).slice(0, 3);
}
