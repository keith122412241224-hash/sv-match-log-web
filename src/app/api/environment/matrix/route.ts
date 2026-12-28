import { UUID } from "@/lib/creator/model";
import { getActiveArchetypes, getCurrentUser, getDecks, getEnvironments } from "@/lib/data";
import { buildEnvironmentMatrix } from "@/lib/environment-matrix";
import { getMemberMatchupAggregates } from "@/lib/matchup-data";
import { parseRankSelection, serializeRankSelection } from "@/lib/rank-selection";

export const dynamic = "force-dynamic";
const reply = (value: unknown, status = 200) => Response.json(value, {
  status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" }
});

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (user?.is_anonymous !== false) return reply({ error: "会員ログインが必要です。" }, 401);
  const params = new URL(request.url).searchParams;
  const environment = params.get("environment");
  if (!environment || !UUID.test(environment) ||
      [...params.keys()].some(key => !["environment", "ranks", "rank"].includes(key) || params.getAll(key).length !== 1)) {
    return reply({ error: "集計条件が不正です。" }, 400);
  }
  let ranks;
  try {
    ranks = parseRankSelection({ rank: params.get("rank") ?? undefined, ranks: params.get("ranks") ?? undefined });
  } catch { return reply({ error: "ランクの指定が不正です。" }, 400); }
  const selected = (await getEnvironments()).find(e => e.id === environment);
  if (!selected) return reply({ error: "環境の指定が不正です。" }, 400);

  try {
    const [aggregates, archetypes] = await Promise.all([
      getMemberMatchupAggregates(environment, ranks), getActiveArchetypes()
    ]);
    // Rank by opponent registrations before adding the reverse perspective.
    const encounters = new Map<string, number>();
    for (const { opponentDeckId: id, total } of aggregates.groups) {
      if (id) encounters.set(id, (encounters.get(id) ?? 0) + total);
    }
    const decks = (archetypes.length ? archetypes : await getDecks())
      .map(({ id, name, class_name }) => ({ id, name, class_name }))
      .sort((a, b) => (encounters.get(b.id) ?? 0) - (encounters.get(a.id) ?? 0) || a.id.localeCompare(b.id));
    // Keep directional aggregates and individual deck metadata on the server.
    return reply({
      environment, name: selected.name, ranks: serializeRankSelection(ranks),
      retrievedAt: new Date().toISOString(), rows: buildEnvironmentMatrix(aggregates, decks)
    });
  } catch {
    return reply({ error: "対面の実測勝率を取得できませんでした。" }, 503);
  }
}
