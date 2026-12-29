import type { AnalysisAggregates } from "@/lib/analysis-aggregates";
import type { DeckSelection } from "@/lib/analysis-deck-selection";
import { getCurrentUser, type MatchFilters } from "@/lib/data";
import { isDeckUuid } from "@/lib/member-decks";
import type { RankSelection } from "@/lib/rank-selection";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type BuildStat = {
  buildId: string | null;
  name: string | null;
  archived: boolean;
  total: number;
  wins: number;
};
export type BuildStats = Record<string, BuildStat[]>;
type Input = MatchFilters & { myDeckIds: DeckSelection; opponentDeckIds: DeckSelection };

// Used only alongside the direct, member-owned, archetype summary. Keep the
// original analysis usable if this optional breakdown is temporarily unavailable.
export async function getMyBuildStats(environment: string, filters: Input, ranks: RankSelection): Promise<unknown> {
  if (filters.includeAllUsers || filters.deckIdField !== "archetype") return undefined;
  try {
    if ((await getCurrentUser())?.is_anonymous !== false) return undefined;
    const client = await createSupabaseServerClient();
    const { data, error } = await client.rpc("get_my_build_stats", {
      p_environment_id: environment || null,
      p_my_deck_ids: filters.myDeckIds,
      p_opponent_deck_ids: filters.opponentDeckIds,
      p_result: filters.result || null,
      p_turn_order: filters.turnOrder || null,
      p_played_from: filters.playedAtFrom || null,
      p_played_to: filters.playedAtTo || null,
      p_rank_filters: ranks
    }).abortSignal(AbortSignal.timeout(6000));
    return error ? null : data;
  } catch {
    return null;
  }
}

// Both queries use the same filters but may see different snapshots during a
// concurrent edit. Never display counts that disagree with the deck totals.
export function checkedBuildStats(value: unknown, aggregates: AnalysisAggregates): BuildStats | null | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return null;
  const rows = new Map<string, BuildStat[]>();
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const { deckId, buildId, name, archived, total, wins } = item;
    if (!isDeckUuid(deckId) || typeof archived !== "boolean"
      || (buildId === null ? name !== null || archived : !isDeckUuid(buildId) || typeof name !== "string" || !name.trim())
      || !Number.isSafeInteger(total) || !Number.isSafeInteger(wins) || wins < 0 || wins > total) return null;
    const key = JSON.stringify([deckId, buildId]);
    if (seen.has(key)) return null;
    seen.add(key);
    const list = rows.get(deckId) ?? [];
    list.push({ buildId, name, archived, total, wins });
    rows.set(deckId, list);
  }
  const counts = new Map<string, { total: number; wins: number }>();
  for (const { cardMyDeckId, total, wins } of aggregates.groups) {
    if (!cardMyDeckId || !rows.has(cardMyDeckId)) continue;
    const count = counts.get(cardMyDeckId) ?? { total: 0, wins: 0 };
    count.total += total;
    count.wins += wins;
    counts.set(cardMyDeckId, count);
  }
  for (const [deckId, list] of rows) {
    const expected = counts.get(deckId);
    if (list.reduce((sum, row) => sum + row.total, 0) !== (expected?.total ?? 0)
      || list.reduce((sum, row) => sum + row.wins, 0) !== (expected?.wins ?? 0)) return null;
    if (!list.some(row => row.buildId)) rows.delete(deckId);
  }
  return Object.fromEntries(rows);
}
