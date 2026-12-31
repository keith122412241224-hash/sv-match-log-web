import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SHADOWVERSE_CLASSES } from "@/lib/constants";

export const windows = [7, 28, 90] as const;
export type UsageDays = typeof windows[number];
type Counts = { users: number; matches: number };
export type UsagePeriod = Counts & {
  first: number;
  continuing: number;
  returning: number;
  multiDay: number;
  fourDays: number;
};
export type UsageDay = Counts & { date: string; first: number };
export type OtherDeckUsage = {
  className: typeof SHADOWVERSE_CLASSES[number];
  my: number;
  myTotal: number;
  opponent: number;
  opponentTotal: number;
};
export type UsageSummary = {
  days: UsageDays;
  asOf: string;
  today: Counts;
  current: UsagePeriod;
  previous: UsagePeriod;
  daily: UsageDay[];
  otherDecks?: OtherDeckUsage[];
};

export function usageDays(value: unknown): UsageDays {
  return windows.find(n => value === String(n)) ?? 28;
}

// Derive every day boundary from the same DB clock, independent of the server's time zone.
export function usageDate(asOf: string, offset: number) {
  return new Date(Date.parse(asOf) + 9 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
}

const count = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
function counts(value: unknown): value is Counts {
  return !!value && typeof value === "object" && "users" in value && "matches" in value &&
    count(value.users) && count(value.matches) && value.users <= value.matches && (value.users > 0 || !value.matches);
}

function period(value: unknown): value is UsagePeriod {
  if (!counts(value)) return false;
  const row = value as Partial<UsagePeriod>;
  return count(row.first) && count(row.continuing) && count(row.returning) &&
    row.first + row.continuing + row.returning === value.users &&
    count(row.fourDays) && count(row.multiDay) && row.fourDays <= row.multiDay && row.multiDay <= value.users;
}

function validOtherDecks(rows: unknown, total: number): rows is OtherDeckUsage[] {
  if (!Array.isArray(rows) || rows.length !== SHADOWVERSE_CLASSES.length) return false;
  let mine = 0, opponents = 0;
  for (const [i, row] of rows.entries()) {
    if (!row || row.className !== SHADOWVERSE_CLASSES[i] || Object.keys(row).length !== 5 ||
        !count(row.my) || !count(row.myTotal) || row.my > row.myTotal ||
        !count(row.opponent) || !count(row.opponentTotal) || row.opponent > row.opponentTotal) return false;
    mine += row.myTotal;
    opponents += row.opponentTotal;
  }
  // Legacy matches can lack a catalog entry on one or both sides.
  return mine <= total && opponents <= total;
}

export function validUsage(value: unknown, days: UsageDays): value is UsageSummary {
  if (!value || typeof value !== "object") return false;
  const { asOf, today, previous, current, daily, otherDecks, days: actual } = value as Partial<UsageSummary>;
  if (days !== actual || typeof asOf !== "string" || !Number.isFinite(Date.parse(asOf)) ||
      !counts(today) || !period(current) || !period(previous) || current.continuing > previous.users ||
      !Array.isArray(daily) || daily.length !== days ||
      (otherDecks !== undefined && !validOtherDecks(otherDecks, current.matches))) return false;
  let matches = 0, first = 0;
  for (const [i, row] of daily.entries()) {
    // Daily rows cross the server/client boundary. Reject extra properties.
    if (!counts(row) || Object.keys(row).length !== 4 || row.date !== usageDate(asOf, i - days) || row.users > current.users ||
        !count(row.first) || row.first > row.users) return false;
    matches += row.matches;
    first += row.first;
  }
  return matches === current.matches && first === current.first;
}

// Called only after the route's admin check. The invoker RPC rechecks the current role.
export async function getAdminUsage(days: UsageDays) {
  try {
    const client = await createSupabaseServerClient();
    const { data, error } = await client.rpc("get_admin_usage_summary", { p_days: days })
      .abortSignal(AbortSignal.timeout(6000));
    return !error && validUsage(data, days) ? data : null;
  } catch {
    return null;
  }
}
