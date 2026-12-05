import { timestampMicros } from "@/lib/postgres-timestamp";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type PublicRank = { name: string; rate: number };
type Snapshot = {
  periodStart: string; periodEnd: string; updatedAt: string; totalMatches: number;
  encounters: PublicRank[]; wins: PublicRank[];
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

export async function getPublicMeta(): Promise<{ environmentName: string; snapshot: Snapshot | null } | null> {
  try {
    const client = await createSupabaseServerClient();
    const { data, error } = await client.rpc("get_current_public_meta").abortSignal(AbortSignal.timeout(4000));
    if (error || !data || typeof data.environmentName !== "string" || !data.environmentName.trim()) return null;
    const { environmentName, periodStart, periodEnd, updatedAt, totalMatches } = data;
    if (Object.keys(data).length === 1) return { environmentName, snapshot: null };
    if (!Number.isSafeInteger(totalMatches) || totalMatches < 3 ||
        timestampMicros(periodStart) >= timestampMicros(periodEnd) || timestampMicros(periodEnd) > timestampMicros(updatedAt)) return null;
    return { environmentName, snapshot: { periodStart, periodEnd, updatedAt, totalMatches,
      encounters: ranking(data.encounters, Number.MIN_VALUE), wins: ranking(data.wins, 0) } };
  } catch {
    return null;
  }
}
