import type { MatchRank } from "@/lib/match-rank";
import type { Match } from "@/types/database";

export const GUEST_MATCHES_STORAGE_KEY = "svml:guest-matches:v1";

// All tabs serialize read-modify-write operations. Never hold this lock over a
// network request or confirmation dialog: guests can still record another game.
export async function withGuestWrite<T>(change: () => T): Promise<T> {
  const locks = window.navigator?.locks;
  return locks ? locks.request(GUEST_MATCHES_STORAGE_KEY, change) : change();
}

export type StoredGuestMatch = Pick<
  Match,
  | "environment_id"
  | "my_deck_id"
  | "opponent_deck_id"
  | "my_archetype_id"
  | "opponent_archetype_id"
  | "turn_order"
  | "result"
  | "played_at"
> & Partial<MatchRank> & { local_id?: string };

export type GuestImportResult = {
  ok: boolean;
  importedIds: string[];
  message: string;
  // Only a definitively ineligible page may be skipped. Never advance on DB or network errors.
  skipped?: boolean;
};

// Preserve the limit of one successful batch per click. The browser bounds the
// request size, and the action also handles older clients that submit all rows.
export async function firstImportableBatch(
  rows: StoredGuestMatch[],
  submit: (batch: StoredGuestMatch[], offset: number) => Promise<GuestImportResult>
): Promise<GuestImportResult> {
  const limit = 200;
  let result: GuestImportResult = { ok: false, importedIds: [], message: "取り込める戦績がありません。端末の戦績は保持しています。" };
  for (let offset = 0; offset < rows.length; offset += limit) {
    result = await submit(rows.slice(offset, offset + limit), offset);
    if (result.ok && offset + limit < rows.length) {
      return { ...result, message: result.message + " 続きはもう一度「正式データに取り込む」を押してください。" };
    }
    if (!result.skipped || result.ok || result.importedIds.length) break;
  }
  return result;
}

function readRecords(raw: string): unknown[] {
  const records: unknown = JSON.parse(raw);
  if (!Array.isArray(records)) throw new Error("端末の戦績形式を確認できません。");
  return records;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Add identity before sending, including for legacy rows. Preserve unrecognized entries.
export function identifyGuestMatches(raw: string, createId = () => crypto.randomUUID()): string {
  const records = readRecords(raw);
  const reserved = new Set(records.flatMap((row) => isRecord(row) && typeof row.local_id === "string" ? [row.local_id] : []));
  const seen = new Set<string>();
  return JSON.stringify(records.map((row) => {
    if (!isRecord(row)) return row;
    let id = typeof row.local_id === "string" ? row.local_id : "";
    if (!id || seen.has(id)) {
      do { id = createId(); } while (reserved.has(id));
      reserved.add(id);
    }
    seen.add(id);
    return { ...row, local_id: id };
  }));
}

// Re-read storage after the response. Only remove unchanged, acknowledged submissions.
export function removeImportedGuestMatches(raw: string, submitted: string, importedIds: string[]): string {
  const snapshots = new Map(readRecords(submitted).flatMap((row) =>
    isRecord(row) && typeof row.local_id === "string" ? [[row.local_id, JSON.stringify(row)] as const] : []
  ));
  const accepted = new Set(importedIds);
  return JSON.stringify(readRecords(raw).filter((row) => {
    if (!isRecord(row) || typeof row.local_id !== "string" || !accepted.has(row.local_id)
      || snapshots.get(row.local_id) !== JSON.stringify(row)) return true;
    accepted.delete(row.local_id);
    return false;
  }));
}
