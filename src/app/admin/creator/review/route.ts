import { NextResponse } from "next/server";
import { getEnvironments } from "@/lib/data";
import { selectInitialEnvironmentId } from "@/lib/environment-selection";
import { publicationFor } from "@/lib/environment-review/workflow";
import { creatorClient, CreatorError } from "@/lib/creator/server";
import { reviewSource } from "@/lib/creator/review-source";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "private, no-store" }
});

export async function GET() {
  try {
    const { client } = await creatorClient();
    const environment = selectInitialEnvironmentId(await getEnvironments());
    if (!environment) return reply({ error: "対象環境を取得できませんでした。" }, 503);
    const edition = await publicationFor(client, environment);
    if (!edition) return reply({ error: "現在の環境に確定版がありません。総合環境評価を確定してから作成してください。" }, 404);
    if (edition.payload.snapshot.environmentId !== environment) {
      return reply({ error: "対象環境と確定版が一致しません。総合環境評価をご確認ください。" }, 409);
    }
    return reply(reviewSource(edition));
  } catch (error) {
    if (error instanceof CreatorError) return reply({ error: error.message }, error.status);
    return reply({ error: "総合環境評価を読み込めませんでした。時間をおいて再度お試しください。" }, 503);
  }
}
