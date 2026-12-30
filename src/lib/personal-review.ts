import type { AnalysisAggregateGroup } from "@/lib/analysis-aggregates";
import type { DisplayPublication } from "@/lib/environment-review/publication";
import { isDeckUuid } from "@/lib/member-decks";

type Counts = { wins: number; total: number };
export type PersonalReviewRow = Counts & {
  myDeckId: string;
  opponentDeckId: string;
  rating: number | null;
  first: Counts;
  second: Counts;
  highlight: boolean;
};
export type PersonalReview =
  | { status: "ready"; periodStart: string; asOf: string; personalAsOf: string; rows: PersonalReviewRow[] }
  | { status: "unpublished" | "unavailable" };

type Pair = Pick<DisplayPublication["payload"]["evaluation"]["pairs"][number], "a" | "b" | "rating">;

export function reviewRatingLabel(value: number | null) {
  return value === null ? "－" : ["× 不利", "▲ 微不利", "△ 五分", "○ 微有利", "◎ 有利"][value + 2] ?? "－";
}

function isPair(value: unknown): value is Pair {
  if (!value || typeof value !== "object") return false;
  const { a, b, rating } = value as Partial<Pair>;
  return isDeckUuid(a) && isDeckUuid(b) && a !== b &&
    (rating === null || (typeof rating === "number" && Number.isInteger(rating) && Math.abs(rating) <= 2));
}

export function personalReviewRows(groups: AnalysisAggregateGroup[], pairs: unknown[]): PersonalReviewRow[] {
  // The published judgment is from A's perspective. Only the judgment is
  // reversed. Each personal match contributes to exactly one ordered pair.
  const ratings = new Map<string, number | null>();
  for (const pair of pairs) {
    if (!isPair(pair) || ratings.has(pair.a + "/" + pair.b)) throw new Error("Invalid published matchup");
    const { a, b, rating } = pair;
    ratings.set(a + "/" + b, rating);
    ratings.set(b + "/" + a, rating ? -rating : rating);
  }

  const rows = new Map<string, PersonalReviewRow>();
  for (const { myDeckId, opponentDeckId, turnOrder, wins, total } of groups) {
    if (!myDeckId || !opponentDeckId) continue;
    const key = myDeckId + "/" + opponentDeckId;
    const row = rows.get(key) ?? {
      myDeckId, opponentDeckId, rating: ratings.get(key) ?? null, wins: 0, total: 0,
      first: { wins: 0, total: 0 }, second: { wins: 0, total: 0 }, highlight: false
    };
    row.wins += wins;
    row.total += total;
    row[turnOrder].wins += wins;
    row[turnOrder].total += total;
    rows.set(key, row);
  }

  for (const row of rows.values()) {
    row.highlight = (row.rating === 1 || row.rating === 2) && row.total >= 10 && row.wins * 2 < row.total;
  }
  return [...rows.values()].sort((a, b) => Number(b.highlight) - Number(a.highlight) || b.total - a.total);
}
