import { homeDayStart } from "@/lib/home-periods";
import type { Match } from "@/types/database";

export type TodayRecord = { dayStart: string; total: number; wins: number; streak: number };
export const dayMs = 86_400_000;

// Newest first. Only the uninterrupted run at the start counts.
export function todayRecord(dayStart: string, rows: readonly Pick<Match, "result">[]): TodayRecord {
  let wins = 0, streak = 0;
  for (const [index, row] of rows.entries()) {
    if (row.result === "win") {
      wins++;
      if (streak === index) streak++;
    }
  }
  return { dayStart, total: rows.length, wins, streak };
}

export function guestTodayRecord(matches: readonly Pick<Match, "environment_id" | "played_at" | "result">[], environmentId: string, now: Date) {
  const dayStart = homeDayStart(now);
  const start = Date.parse(dayStart);
  const today = matches.filter(row => {
    const played = Date.parse(row.played_at);
    return row.environment_id === environmentId && played >= start && played < start + dayMs;
  });
  return todayRecord(dayStart, today.sort((a, b) => Date.parse(b.played_at) - Date.parse(a.played_at)));
}
