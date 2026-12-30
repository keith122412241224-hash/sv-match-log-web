import { parseAnalysisAggregates } from "@/lib/analysis-aggregates";
import { getAdminStatus, getCurrentUser } from "@/lib/data";
import { isDeckUuid } from "@/lib/member-decks";
import { personalReviewRows, type PersonalReview } from "@/lib/personal-review";
import { RANK_ATOMS } from "@/lib/rank-selection";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Bound only this optional comparison. Cancelling the shared role lookup
// would also affect the navigation and any other consumer in this render.
async function reviewAdminStatus(userId: string, signal: AbortSignal) {
  if (signal.aborted) return null;
  let onAbort: () => void;
  const timeout = new Promise<null>(resolve => {
    onAbort = () => resolve(null);
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([getAdminStatus(userId), timeout]);
  } finally {
    signal.removeEventListener("abort", onAbort!);
  }
}

// Use the same audience-specific edition as /api/environment/review. Never
// fall back to an admin edition for a member or return the release payload.
export async function getPersonalReview(environmentId: string, myDeckId?: string): Promise<PersonalReview> {
  const unavailable = { status: "unavailable" } as const;
  if (!isDeckUuid(environmentId) || (myDeckId !== undefined && !isDeckUuid(myDeckId))) return unavailable;
  try {
    const user = await getCurrentUser();
    if (user?.is_anonymous !== false) return unavailable;
    const signal = AbortSignal.timeout(6000);
    const admin = await reviewAdminStatus(user.id, signal);
    if (admin === null) return unavailable;
    const client = await createSupabaseServerClient();
    const fields = "as_of,environmentId:payload->snapshot->>environmentId,periodStart:payload->snapshot->>periodStart,asOf:payload->snapshot->>asOf,pairs:payload->evaluation->pairs";
    const query = admin
      ? client.from("environment_review_publications").select(fields)
      : client.from("environment_review_member_releases").select(fields).eq("active", true);
    const { data, error } = await query.eq("environment_id", environmentId).abortSignal(signal).maybeSingle();
    if (error) return unavailable;
    if (!data) return { status: "unpublished" };
    const { periodStart, asOf, pairs } = data;
    if (data.environmentId !== environmentId || typeof periodStart !== "string" || typeof asOf !== "string" ||
        !(Date.parse(periodStart) < Date.parse(asOf)) || Date.parse(asOf) !== Date.parse(data.as_of) ||
        !Array.isArray(pairs)) return unavailable;

    // Keep the published judgment as of its snapshot. Only the personal
    // results advance, using one server timestamp for the query and display.
    const now = Date.now();
    if (Date.parse(asOf) > now) return unavailable;
    const personalAsOf = new Date(now).toISOString();
    const result = await client.rpc("get_analysis_aggregates_v3_exclusive", {
      p_environment_id: environmentId, p_played_from: periodStart, p_played_to: personalAsOf,
      p_rank_filters: RANK_ATOMS, p_include_all_users: false, p_include_reversed: false,
      p_use_archetype: true, p_my_deck_id: myDeckId ?? null, p_opponent_deck_id: null,
      p_result: null, p_turn_order: null, p_recent_deck_ids: []
    }).abortSignal(signal);
    if (result.error) return unavailable;
    const stats = parseAnalysisAggregates(result.data, []);
    if (stats.registeredMatches !== stats.perspectives ||
        (myDeckId && stats.groups.some(group => group.myDeckId !== myDeckId))) return unavailable;
    return { status: "ready", periodStart, asOf, personalAsOf, rows: personalReviewRows(stats.groups, pairs) };
  } catch {
    return unavailable;
  }
}
