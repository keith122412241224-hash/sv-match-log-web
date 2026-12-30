import { parseDeckSelection } from '@/lib/analysis-deck-selection';
import { selectInitialEnvironmentId } from '@/lib/environment-selection';
import { parseRankSelection } from '@/lib/rank-selection';
import { isMatchResult, isTurnOrder } from '@/components/analysis/AnalysisFilters';
import { checkedBuildStats, getMyBuildStats } from '@/lib/analysis-builds';
import { getAnalysisAggregates } from '@/lib/analysis-data';
import { getAnalysisArchetypes, getDecks, getEnvironments, getIsAdmin } from '@/lib/data';
import { resolveWinRateMode } from '@/lib/match-perspectives';
import { validateAnalysisDates } from '@/lib/analysis-date-query';
export type AnalysisSearchParams = {
  environment?: string;
  myDeck?: string | string[];
  myDeckIds?: string | string[];
  opponentDeck?: string | string[];
  opponentDeckIds?: string | string[];
  turnOrder?: string;
  result?: string;
  playedFrom?: string | string[];
  playedTo?: string | string[];
  scope?: string;
  winRateMode?: string;
  rank?: string;
  ranks?: string;
};

export class AnalysisCatalogError extends Error {
  constructor(readonly resource: "環境" | "デッキ", readonly empty = false) {
    super(empty ? "環境がまだありません。" : `${resource}一覧を取得できませんでした。`);
  }
}

export async function getAnalysisPageData(params: AnalysisSearchParams) {
  const requested = new Set([
    ...(parseDeckSelection(params.myDeck, params.myDeckIds) ?? []),
    ...(parseDeckSelection(params.opponentDeck, params.opponentDeckIds) ?? [])
  ]);
  const selectedRanks = parseRankSelection(params);
  const dates = validateAnalysisDates(params);
  if (!dates.ok) throw new Error(dates.error.message);
  const [environments, isAdmin] = await Promise.all([getEnvironments("strict"), getIsAdmin()]);
  if (!environments?.length) throw new AnalysisCatalogError("環境", environments !== null);
  const selectedScope = isAdmin && params.scope === "all" ? "all" : "mine";
  const winRateMode = resolveWinRateMode(params.winRateMode, selectedScope);
  const selectedEnvironmentId = selectInitialEnvironmentId(environments, params.environment);
  const [decks, catalog] = await Promise.all([getDecks(), getAnalysisArchetypes().catch(() => null)]);
  if (!catalog) throw new AnalysisCatalogError("デッキ");
  const selectedEnvironmentName = environments.find((environment) => environment.id === selectedEnvironmentId)?.name;
  // Keep legacy deck-ID bookmarks valid when there are no active archetypes.
  // Unfiltered history still uses archetype IDs, even if every deck was retired.
  const noActive = catalog.every(deck => deck.is_active === false);
  const legacy = !catalog.length || (noActive && requested.size > 0 && !catalog.some(deck => requested.has(deck.id)));
  const candidates = legacy ? decks : catalog;
  // With no active deck and no filter, only the returned groups tell us which
  // catalog is needed. Request both sets of recent results in that case.
  const includeLegacy = noActive && !legacy && !requested.size;
  const recentIds = (includeLegacy ? [...catalog, ...decks] : candidates).map(deck => deck.id);
  const selectedMyDeckIds = parseDeckSelection(params.myDeck, params.myDeckIds, candidates);
  const selectedOpponentDeckIds = parseDeckSelection(params.opponentDeck, params.opponentDeckIds, candidates);
  const selectedMyDeckId = selectedMyDeckIds?.length === 1 ? selectedMyDeckIds[0] : "";
  const selectedOpponentDeckId = selectedOpponentDeckIds?.length === 1 ? selectedOpponentDeckIds[0] : "";
  const selectedTurnOrder = params.turnOrder && isTurnOrder(params.turnOrder) ? params.turnOrder : "";
  const selectedResult = params.result && isMatchResult(params.result) ? params.result : "";
  const { playedFrom: selectedPlayedFrom, playedTo: selectedPlayedTo } = dates.value;
  const deckIdField = legacy ? "deck" : "archetype";
  const filters = {
    myDeckIds: selectedMyDeckIds,
    opponentDeckIds: selectedOpponentDeckIds,
    turnOrder: selectedTurnOrder || undefined,
    result: selectedResult || undefined,
    playedAtFrom: dates.value.playedAtFrom,
    playedAtTo: dates.value.playedAtTo,
    deckIdField,
    includeAllUsers: selectedScope === "all"
  } as const;
  const [aggregates, buildRows] = await Promise.all([
    getAnalysisAggregates(selectedEnvironmentId, winRateMode, filters, recentIds, selectedRanks),
    selectedScope === "mine" && winRateMode === "direct"
      ? getMyBuildStats(selectedEnvironmentId, filters, selectedRanks) : undefined
  ]);
  const buildStats = checkedBuildStats(buildRows, aggregates);

  // Keep stopped decks only for the accepted scope/filter or an explicit
  // selection (including zero results). Do not send unused entries to the UI.
  const included = new Set<string | null>(requested);
  for (const group of aggregates.groups) {
    included.add(group.myDeckId);
    included.add(group.opponentDeckId);
  }
  const archetypes = legacy ? [] : catalog
    .filter(deck => deck.is_active !== false || included.has(deck.id))
    .map(({ id, name, class_name, is_active }) => ({
      id, name: is_active === false ? name + "（停止済み）" : name, class_name
    }));
  const deckLabels = decks.map(({ id, name, class_name }) => ({ id, name, class_name }));
  const matrixDecks = archetypes.length ? archetypes : deckLabels;
  const visible = new Set(matrixDecks.map(deck => deck.id));
  const results = includeLegacy
    ? { ...aggregates, recent: aggregates.recent.filter(row => row.deckId && visible.has(row.deckId)) }
    : aggregates;
  return { environments: environments.map(({ id, name }) => ({ id, name })), isAdmin, selectedRanks, selectedScope, winRateMode, selectedEnvironmentId,
    decks: deckLabels, archetypes, selectedEnvironmentName, matrixDecks,
    selectedMyDeckIds, selectedOpponentDeckIds, selectedMyDeckId, selectedOpponentDeckId, selectedTurnOrder, selectedResult, selectedPlayedFrom, selectedPlayedTo, aggregates: results, buildStats };
}
export type AnalysisPageData = Awaited<ReturnType<typeof getAnalysisPageData>>;
