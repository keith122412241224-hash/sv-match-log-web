import { getCurrentUser } from "@/lib/data";
import { homeDayStart } from "@/lib/home-periods";
import { dayMs, todayRecord } from "@/lib/match-today";
import { isDeckUuid } from "@/lib/member-decks";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Match } from "@/types/database";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
  const reply = (body: unknown, status: number) => Response.json(body, { headers, status });
  const unavailable = () => reply(null, 503);
  try {
    const user = await getCurrentUser();
    if (user?.is_anonymous !== false) return reply(null, 401);
    const query = new URL(request.url).searchParams;
    const environment = query.get("environment_id");
    if (!isDeckUuid(environment) || query.size !== 1) return reply(null, 400);

    const client = await createSupabaseServerClient();
    const start = homeDayStart(new Date());
    const end = new Date(Date.parse(start) + dayMs).toISOString();
    const rows: Pick<Match, "result">[] = [];
    const pageSize = 500;
    const signal = AbortSignal.timeout(5000);
    // Same ordering as the home page, without truncating streaks at 20 games.
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await client.from("matches").select("result")
        .eq("user_id", user.id).eq("environment_id", environment)
        .gte("played_at", start).lt("played_at", end)
        .order("played_at", { ascending: false }).order("id", { ascending: false })
        .range(from, from + pageSize - 1).abortSignal(signal);
      if (error || !data || data.some(row => row.result !== "win" && row.result !== "lose")) return unavailable();
      rows.push(...data);
      if (data.length < pageSize) return reply(todayRecord(start, rows), 200);
    }
  } catch {
    return unavailable();
  }
}
