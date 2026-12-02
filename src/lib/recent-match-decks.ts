import { timestampMicros } from "@/lib/postgres-timestamp";

export type DeckUse = { deckId: string; matchId: string | null; savedAt: string };

export function recentDeckKey(userId?: string, guest = false) {
  if (guest) return "svml:recent-decks:v1:guest";
  return userId ? `svml:recent-decks:v1:user:${encodeURIComponent(userId)}` : null;
}

function read(key: string): DeckUse[] {
  // A denied read must abort the write too; treating it as empty would discard existing history.
  const raw = window.localStorage.getItem(key);
  if (!raw) return [];
  try {
    const rows = JSON.parse(raw);
    if (!Array.isArray(rows) || rows.length > 3) return [];
    for (const row of rows) {
      if (!row || typeof row.deckId !== "string" || !row.deckId ||
        !(row.matchId === null || typeof row.matchId === "string") || typeof row.savedAt !== "string") return [];
      timestampMicros(row.savedAt);
    }
    return rows;
  } catch { return []; }
}

export function recentDeckIds(key: string): string[] {
  try { return [...new Set(read(key).map(row => row.deckId))]; }
  catch { return []; }
}

function mostRecent(uses: DeckUse[]) {
  const sorted = uses.sort((a, b) => {
    const time = timestampMicros(b.savedAt) - timestampMicros(a.savedAt);
    if (time !== BigInt(0)) return time > BigInt(0) ? 1 : -1;
    return (b.matchId ?? "").localeCompare(a.matchId ?? "");
  });
  return sorted.filter((row, i) => sorted.findIndex(other => other.deckId === row.deckId) === i).slice(0, 3);
}

// Readers see one complete value. Writers in all tabs use the same account-specific lock.
async function change(key: string | null, update: (rows: DeckUse[]) => DeckUse[] | null) {
  if (!key) return null;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const controller = new AbortController();
    // A busy tab may delay history, but must not hold up match confirmation.
    timeout = setTimeout(() => controller.abort(), 200);
    return await navigator.locks.request(key, { signal: controller.signal }, () => {
      const previous = read(key);
      const next = update(previous);
      if (!next) return null;
      window.localStorage.setItem(key, JSON.stringify(next));
      return previous;
    });
  } catch { return null; } // Optional preference; never retry the match for a storage failure.
  finally { clearTimeout(timeout); }
}

export function rememberRecentDeck(key: string | null, use: DeckUse) {
  return change(key, rows => {
    if (!use.deckId || (use.matchId && rows.some(row => row.matchId === use.matchId))) return null;
    // Guest saves complete locally; their lock order is their confirmation order.
    if (!use.matchId) return [use, ...rows.filter(row => row.deckId !== use.deckId)].slice(0, 3);
    return mostRecent([use, ...rows]);
  });
}

export function correctRecentDeck(key: string | null, matchId: string, deckId: string, previous: DeckUse[] | null) {
  return change(key, rows => {
    const latest = rows[0];
    if (!deckId || latest?.matchId !== matchId) return null;
    // Retain uses confirmed by another tab since this form opened, including late acknowledgements.
    return mostRecent([{ ...latest, deckId }, ...rows.slice(1), ...(previous ?? [])]);
  });
}
