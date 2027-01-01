import { currentDeckName, mentionsDeck, withCurrentDeckName } from "./deck-names";
import type { ReportSummary } from "./environment-report";
import type { getPublicMatchups } from "./public-matchups";

type Matchups = NonNullable<Awaited<ReturnType<typeof getPublicMatchups>>>;
type Edition = Pick<Matchups, "environmentName" | "publishedAt" | "periodStart" | "periodEnd">;

// The two public RPCs read the active publication separately. Never join across a replacement.
export function matchingMatrix(tier: Edition | null, matrix: Matchups | null) {
  return tier && matrix?.decks.length && tier.environmentName === matrix.environmentName &&
    tier.publishedAt === matrix.publishedAt && tier.periodStart === matrix.periodStart &&
    tier.periodEnd === matrix.periodEnd ? matrix : null;
}

export function uniqueOpponent(matrix: Matchups | null, name: string) {
  const current = currentDeckName(name);
  const decks = matrix?.decks.filter(deck => currentDeckName(deck.name, deck.className) === current);
  return decks?.length === 1 ? decks[0] : null;
}

export function counterpicks(matrix: Matchups | null, opponent: string) {
  if (!matrix) return { message: "この環境の相性判定を準備中です。" };
  const selected = uniqueOpponent(matrix, opponent);
  if (!selected) return { message: "このデッキは現在の公開相性表と照合できません。" };
  // Public deck IDs are positions within this matrix. Rows are our decks, columns our opponent.
  const column = selected.deckId;
  const rows = matrix.decks.flatMap(deck => {
    const rating = matrix.ratings[deck.deckId][column];
    return deck.deckId === column || rating == null ? [] : [{ deck: withCurrentDeckName(deck), rating }];
  });
  if (!rows.length) return { message: "この相手との公開済みの判定はありません。" };
  const picks = rows.filter(row => row.rating === 2 || row.rating === 1).sort((a, b) => b.rating - a.rating);
  if (!picks.length) return { message: "公開済みの対面に、有利・微有利の判定はありません。" };

  return { picks };
}

export function relatedReport(reports: ReportSummary[], environment: string, opponent: string, candidates: string[]) {
  return reports.find(report => {
    if (report.environment !== environment) return false;
    const text = report.title + "\n" + report.summary;
    return mentionsDeck(text, opponent) && candidates.some(name => mentionsDeck(text, name));
  });
}
