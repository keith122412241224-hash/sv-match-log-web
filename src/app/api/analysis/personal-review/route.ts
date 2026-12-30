import { getCurrentUser } from "@/lib/data";
import { isDeckUuid } from "@/lib/member-decks";
import { getPersonalReview } from "@/lib/personal-review-server";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
  const reply = (body: unknown, status: number) => Response.json(body, { headers, status });
  if ((await getCurrentUser())?.is_anonymous !== false) return reply({ error: "会員ログインが必要です。" }, 401);
  const query = new URL(request.url).searchParams;
  const environment = query.get("environment");
  const myDeck = query.get("myDeck") ?? undefined;
  if (!isDeckUuid(environment) || (myDeck !== undefined && !isDeckUuid(myDeck)) ||
      [...query.keys()].some(key => !["environment", "myDeck"].includes(key) || query.getAll(key).length !== 1)) {
    return reply({ error: "環境または使用デッキの指定が不正です。" }, 400);
  }
  const review = await getPersonalReview(environment.toLowerCase(), myDeck?.toLowerCase());
  return reply(review, review.status === "unavailable" ? 503 : 200);
}
