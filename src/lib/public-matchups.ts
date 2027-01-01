import { currentDeckName } from "@/lib/deck-names";
import { timestampMicros } from "@/lib/postgres-timestamp";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseMatchups(value: unknown) {
  if (!record(value)) return null;
  const { environmentName, periodStart, periodEnd, publishedAt, decks, pairs } = value;
  if (typeof environmentName !== "string" || !environmentName.trim() ||
      typeof periodStart !== "string" || typeof periodEnd !== "string" || typeof publishedAt !== "string" ||
      timestampMicros(periodStart) > timestampMicros(periodEnd) || timestampMicros(periodEnd) > timestampMicros(publishedAt) ||
      !Array.isArray(decks) || decks.length > 8 || !Array.isArray(pairs) || pairs.length > 28) return null;

  const visible = decks.map((deck: unknown, index) => {
    if (!record(deck) || typeof deck.name !== "string" || !deck.name.trim() || typeof deck.className !== "string") {
      throw new Error("公開デッキの形式が不正です。");
    }
    return { deckId: index, name: currentDeckName(deck.name, deck.className), className: deck.className };
  });
  const ratings = visible.map(() => Array<number | null>(visible.length).fill(null));
  for (const pair of pairs as unknown[]) {
    if (!record(pair)) return null;
    const { a, b, rating } = pair;
    if (typeof a !== "number" || typeof b !== "number" || !Number.isInteger(a) || !Number.isInteger(b) ||
        !visible[a] || !visible[b] || a === b || ratings[a][b] !== null ||
        typeof rating !== "number" || !Number.isInteger(rating) || Math.abs(rating) > 2) return null;
    ratings[a][b] = rating;
    ratings[b][a] = -rating;
  }
  return { environmentName, periodStart, periodEnd, publishedAt, decks: visible, ratings };
}

export async function getPublicMatchups() {
  try {
    const client = await createSupabaseServerClient();
    const {data, error} = await client.rpc("get_current_public_environment_matchups").abortSignal(AbortSignal.timeout(4000));
    return error ? null : parseMatchups(data);
  } catch {
    return null;
  }
}
