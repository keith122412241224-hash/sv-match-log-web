import { getCurrentUser } from "./data";
import { createSupabaseServerClient } from "./supabase/server";
import { parseBuildCards, type MemberDeckState } from "./member-decks";

// PostgREST may return PostgreSQL xid as a JSON number or decimal string.
// Only normal transaction IDs are usable; a missing version must never be
// interpreted as permission to perform an unconditional UPDATE.
export function buildXid(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const raw = String(value);
  return /^[1-9][0-9]{0,9}$/.test(raw) && Number(raw) >= 3 && Number(raw) <= 4294967295 ? raw : null;
}

export async function getMemberDeckState(withCards = true): Promise<MemberDeckState> {
  const empty: MemberDeckState = { favorites: [], builds: [], active: {} };
  try {
    const user = await getCurrentUser();
    if (user?.is_anonymous !== false) return empty;
    const db = await createSupabaseServerClient();
    const list = async (versioned: boolean) => {
      const collection = db.from("deck_builds");
      const summary = !withCards ? collection.select("id,archetype_id,name,archived,has_image")
        : versioned ? collection.select("id,archetype_id,name,archived,has_image,cards,xmin")
        : collection.select("id,archetype_id,name,archived,has_image,cards");
      return await summary.eq("user_id", user.id).order("created_at", { ascending: false }).order("id")
        .abortSignal(AbortSignal.timeout(5000));
    };
    const [preferences, first] = await Promise.all([
      db.from("member_deck_settings").select("archetype_id,favorite,active_build_id")
        .eq("user_id", user.id).abortSignal(AbortSignal.timeout(5000)),
      list(withCards)
    ]);
    // Some API versions may reject a system column. Keep recipes readable
    // and registration available. The match picker never requests xmin.
    const rows = withCards && first.error && (first.status === 400 || first.status === 403 ||
      ["42703", "42501", "PGRST204"].includes(first.error.code)) ? await list(false) : first;
    if (preferences.error || rows.error || !preferences.data || !rows.data) return { ...empty, unavailable: true };
    const builds = rows.data.map(row => ({
      id: row.id, archetype_id: row.archetype_id, name: row.name, archived: row.archived, revision: withCards && "xmin" in row ? buildXid(row.xmin) : null,
      has_image: row.has_image, cards: "cards" in row ? parseBuildCards(row.cards) ?? [] : []
    }));
    const active = Object.fromEntries(preferences.data.map(s => [s.archetype_id, s.active_build_id]));
    const favorites = preferences.data.filter(s => s.favorite).map(s => s.archetype_id);
    const ids = [...new Set([...favorites, ...builds.map(s => s.archetype_id)])];
    // Old recipes stay accessible after a standard deck retires. Avoid a long
    // URL containing every ID and never send the retired catalog to the client.
    if (withCards && ids.length) {
      const retired = await db.from("deck_archetypes").select("id,name,class_name")
        .eq("is_active", false).abortSignal(AbortSignal.timeout(5000));
      if (retired.data) return { favorites, builds, active, inactiveDecks: retired.data.filter(d => ids.includes(d.id)) };
    }
    return { favorites, builds, active };
  } catch {
    return { ...empty, unavailable: true };
  }
}

// A missing link is a legacy or unassigned match. A failed lookup must not be
// interpreted as a successful, unassigned replay.
export async function readMatchBuild(matchId: string): Promise<string | null> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("match_builds").select("build_id").eq("match_id", matchId).maybeSingle();
  if (error) throw new Error("構築の確認に失敗しました。");
  return data?.build_id ?? null;
}
