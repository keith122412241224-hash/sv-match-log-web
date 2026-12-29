import { getCurrentUser } from "./data";
import { createSupabaseServerClient } from "./supabase/server";
import { parseBuildCards, type MemberDeckState } from "./member-decks";

export async function getMemberDeckState(withCards = true): Promise<MemberDeckState> {
  const empty: MemberDeckState = { favorites: [], builds: [], active: {} };
  try {
    const user = await getCurrentUser();
    if (user?.is_anonymous !== false) return empty;
    const db = await createSupabaseServerClient();
    const collection = db.from("deck_builds");
    const summary = withCards ? collection.select("id,archetype_id,name,archived,has_image,cards")
      : collection.select("id,archetype_id,name,archived,has_image");
    const [preferences, rows] = await Promise.all([
      db.from("member_deck_settings").select("archetype_id,favorite,active_build_id")
        .eq("user_id", user.id).abortSignal(AbortSignal.timeout(5000)),
      summary.eq("user_id", user.id).order("created_at", { ascending: false }).order("id")
        .abortSignal(AbortSignal.timeout(5000))
    ]);
    if (preferences.error || rows.error || !preferences.data || !rows.data) return { ...empty, unavailable: true };
    const builds = rows.data.map(row => ({
      id: row.id, archetype_id: row.archetype_id, name: row.name, archived: row.archived,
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
