import { withCurrentDeckName } from "@/lib/deck-names";
import { timestampMicros } from "@/lib/postgres-timestamp";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type PublicRank = { name: string; rate: number };
export type PublicMovement = { name: string; previousRate?: number; currentRate?: number };
export type PublicComparison = { previousStart: string; increases: PublicMovement[]; decreases: PublicMovement[] };
export type PublicTrends = { history: (number | null)[][]; comparison: PublicComparison | null };
type Snapshot = {
  periodStart: string; periodEnd: string; updatedAt: string; totalMatches: number;
  encounters: PublicRank[]; wins: PublicRank[]; trends?: PublicTrends;
};

function ranking(value: unknown, minimum: number): PublicRank[] {
  if (!Array.isArray(value) || value.length > 5) throw new Error("Invalid ranking");
  return value.map((row, i) => {
    if (!row || typeof row.name !== "string" || !row.name.trim() ||
        !Number.isFinite(row.rate) || row.rate < minimum || row.rate > 100 ||
        (i > 0 && row.rate > value[i - 1].rate)) throw new Error("Invalid row");
    return { name: row.name, rate: row.rate };
  });
}

const displayedRate = (rate: unknown): rate is number =>
  typeof rate === "number" && rate >= 0 && rate <= 100 && Number.isInteger(rate * 10);

function movements(value: unknown, sign: 1 | -1, encounters: PublicRank[]): PublicMovement[] {
  if (!Array.isArray(value) || value.length > 3) throw new Error("Invalid changes");
  return value.map((row, i) => {
    if (!row || typeof row.name !== "string" || !row.name.trim()) throw new Error("Invalid deck");
    const { name, previousRate, currentRate } = row;
    if ("previousRate" in row || "currentRate" in row) {
      if (!displayedRate(previousRate) || !displayedRate(currentRate) ||
          (currentRate * 10 - previousRate * 10) * sign < 5) throw new Error("Invalid rates");
      // Preserve the server's order based on unrounded changes. Match the headline
      // display at half-tenth ties, where JS and PostgreSQL can round differently.
      const rank = encounters.find(r => r.name === name);
      if (rank && Math.abs(rank.rate - currentRate) > 0.05000001) throw new Error("Inconsistent rate");
      return { name, previousRate, currentRate: rank ? Number(rank.rate.toFixed(1)) : currentRate };
    }
    // During the application-first rollout the old RPC only has a rounded
    // difference. Never infer a prior observation from it.
    if (!Number.isFinite(row.delta) ||
        row.delta * sign < 0.5 || row.delta * sign > 100 || !Number.isInteger(row.delta * 10) ||
        (i > 0 && row.delta * sign > value[i - 1].delta * sign)) throw new Error("Invalid change");
    return { name };
  });
}

const dayMicros = BigInt(86400 * 1_000_000);
const week = BigInt(7) * dayMicros;
const halfHour = BigInt(1800 * 1_000_000);

function parseTrends(raw: unknown, snapshot: Snapshot): PublicTrends | undefined {
  // An old RPC, or a malformed optional projection, must not hide the existing TOP5.
  if (!raw || typeof raw !== "object" || !("history" in raw) || !("comparison" in raw)) return;
  const end = timestampMicros(snapshot.periodEnd);
  const duration = end - timestampMicros(snapshot.periodStart);
  if (duration > week || end % halfHour !== BigInt(0) ||
      !Array.isArray(raw.history) || raw.history.length !== snapshot.encounters.length) return;

  const history: PublicTrends["history"] = [];
  for (const [i, values] of raw.history.entries()) {
    if (!Array.isArray(values) || values.length !== 7 ||
        values.some((rate, j) => rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 100 ||
          !Number.isInteger(rate * 10) || BigInt(6 - j) * dayMicros >= duration)) ||
        values[6] === null || Math.abs(values[6] - snapshot.encounters[i].rate) > 0.05000001) return;
    // Use the headline's display rounding even for a half-tenth tie.
    history.push([...values.slice(0, 6), Number(snapshot.encounters[i].rate.toFixed(1))]);
  }

  let comparison: PublicComparison | null = null;
  const c = raw.comparison;
  if (duration === week && snapshot.totalMatches >= 30 && c && typeof c === "object" &&
      "previousStart" in c && typeof c.previousStart === "string" && "increases" in c && "decreases" in c) {
    try {
      if (end - timestampMicros(c.previousStart) === week * BigInt(2)) {
        comparison = { previousStart: c.previousStart, increases: movements(c.increases, 1, snapshot.encounters),
          decreases: movements(c.decreases, -1, snapshot.encounters) };
      }
    } catch { /* Ignore invalid comparisons without losing valid daily samples. */ }
  }
  return { history, comparison };
}

export async function getPublicMeta(): Promise<{ environmentName: string; snapshot: Snapshot | null } | null> {
  try {
    const client = await createSupabaseServerClient();
    const { data, error } = await client.rpc("get_current_public_meta").abortSignal(AbortSignal.timeout(4000));
    if (error || !data || typeof data.environmentName !== "string" || !data.environmentName.trim()) return null;
    const { environmentName, periodStart, periodEnd, updatedAt, totalMatches } = data;
    if (Object.keys(data).length === 1) return { environmentName, snapshot: null };
    if (!Number.isSafeInteger(totalMatches) || totalMatches < 3 ||
        timestampMicros(periodStart) >= timestampMicros(periodEnd) || timestampMicros(periodEnd) > timestampMicros(updatedAt)) return null;
    const snapshot: Snapshot = { periodStart, periodEnd, updatedAt, totalMatches,
      encounters: ranking(data.encounters, Number.MIN_VALUE), wins: ranking(data.wins, 0) };
    const trends = parseTrends(data.trends, snapshot);
    // Validate the original snapshot and movement rates together before relabeling.
    snapshot.encounters = snapshot.encounters.map(withCurrentDeckName);
    snapshot.wins = snapshot.wins.map(withCurrentDeckName);
    if (trends?.comparison) {
      trends.comparison.increases = trends.comparison.increases.map(withCurrentDeckName);
      trends.comparison.decreases = trends.comparison.decreases.map(withCurrentDeckName);
    }
    if (trends) snapshot.trends = trends;
    return { environmentName, snapshot };
  } catch {
    return null;
  }
}
