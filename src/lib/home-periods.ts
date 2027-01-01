import { currentDeckName } from "./deck-names";
import { calculateWinRate } from "@/lib/analytics";
import type { AnalysisAggregateGroup } from "@/lib/analysis-aggregates";
import type { HomeDashboardData, MatchSummaryStats } from "@/lib/data";
import type { MatchResult, TurnOrder } from "@/types/database";

type Counts = { total: number; wins: number };
type Deck = { name: string; class_name?: string | null };
type Period = MatchSummaryStats & {
  turns: Record<TurnOrder, Counts> | null;
  opponents: (Deck & { count: number })[] | null;
  results: MatchResult[];
};
export type HomePeriodsData = {
  today: Period | null;
  recent: Period;
  environment: Period;
  dayStart: string;
};
type Input = {
  dashboard: HomeDashboardData;
  dayStart: string;
  decks?: readonly (Deck & { id: string })[];
  environmentGroups?: readonly AnalysisAggregateGroup[] | null;
  todayGroups?: readonly AnalysisAggregateGroup[] | null;
};

const dayMs = 24 * 60 * 60 * 1000;
const offsetMs = 9 * 60 * 60 * 1000;

export function homeDayStart(now: Date) {
  const jstDay = Math.floor((now.getTime() + offsetMs) / dayMs);
  return new Date(jstDay * dayMs - offsetMs).toISOString();
}

type Entry = Counts & { turnOrder: TurnOrder; opponent: Deck | null | undefined };
function summarize(entries: Entry[], results: MatchResult[]): Period {
  const turns = { first: { total: 0, wins: 0 }, second: { total: 0, wins: 0 } };
  const opponents = new Map<string, Deck & { count: number }>();
  for (const entry of entries) {
    turns[entry.turnOrder].wins += entry.wins;
    turns[entry.turnOrder].total += entry.total;
    const deck = entry.opponent;
    // Unclassified matches still count towards the win rate.
    if (!deck?.name) continue;
    const name = currentDeckName(deck.name, deck.class_name);
    const key = JSON.stringify([deck.class_name, name]);
    const item = opponents.get(key) ?? { name, class_name: deck.class_name, count: 0 };
    item.count += entry.total;
    opponents.set(key, item);
  }
  const wins = turns.first.wins + turns.second.wins;
  const total = turns.first.total + turns.second.total;
  return {
    total, wins, winRate: calculateWinRate(wins, total), turns, results,
    firstWinRate: calculateWinRate(turns.first.wins, turns.first.total),
    secondWinRate: calculateWinRate(turns.second.wins, turns.second.total),
    // Both sources are newest first. Keep the most recent opponent first on ties.
    opponents: entries.some(entry => entry.opponent === undefined) ? null
      : [...opponents.values()].sort((a, b) => b.count - a.count).slice(0, 3)
  };
}

function fromMatches(matches: HomeDashboardData["recent"]) {
  return summarize(matches.map(match => ({
    total: 1, wins: Number(match.result === "win"), turnOrder: match.turn_order, opponent: match.opponent_deck
  })), matches.map(match => match.result));
}

// Only aggregated counts and a bounded list of win/loss marks reach the client.
export function buildHomePeriods({ dashboard, dayStart, environmentGroups, todayGroups, decks }: Input): HomePeriodsData {
  const { summary } = dashboard;
  const matches = dashboard.recent.slice(0, 20);
  const recent = fromMatches(matches);
  const byId = new Map(decks?.map(deck => [deck.id, deck]));
  function grouped(groups: Input["environmentGroups"], results: MatchResult[]) {
    if (!groups) return null;
    // With p_use_archetype=false the card key identifies the deck in getDecks().
    const period = summarize(groups.map(({ turnOrder, total, wins, cardOpponentDeckId }) => ({
      turnOrder, total, wins, opponent: cardOpponentDeckId ? byId.get(cardOpponentDeckId) : null
    })), results);
    // The dashboard and optional aggregates may straddle a concurrent edit.
    const wins = results.filter(result => result === "win").length;
    if (period.wins < wins || period.total - period.wins < results.length - wins) return null;
    return period;
  }
  const complete = recent.total === summary.total;
  const all = complete ? recent : grouped(environmentGroups, recent.results);
  const environment = all && all.total === summary.total && all.wins === summary.wins
    ? { ...all, ...summary }
    : { ...summary, turns: null, opponents: null, results: recent.results };

  const start = Date.parse(dayStart);
  const todayMatches = matches.filter(match => {
    const time = Date.parse(match.played_at);
    return start <= time && time < start + dayMs;
  });
  // Seeing an earlier day proves the bounded list covers today in full.
  const hasEarlierDay = matches.some(match => Date.parse(match.played_at) < start);
  const today = complete || hasEarlierDay
    ? fromMatches(todayMatches)
    : grouped(todayGroups, todayMatches.map(match => match.result));
  return { today, recent, environment, dayStart };
}

export function streakLabel(results: MatchResult[]) {
  let count = 0;
  while (count < results.length && results[count] === results[0]) count++;
  if (count < 2) return "";
  const mark = results[0] === "win" ? "勝" : "敗";
  return count === results.length ? `直近${count}戦全${mark}` : `${count}連${mark}中`;
}
