import { NextResponse } from "next/server";
import { confirmedReview } from "@/lib/creator/live-edition";
import { creatorClient, CreatorError } from "@/lib/creator/server";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "private, no-store" }
});

export async function GET() {
  try {
    const { client } = await creatorClient();
    return reply(await confirmedReview(client));
  } catch (error) {
    if (error instanceof CreatorError) return reply({ error: error.message }, error.status);
    return reply({ error: "総合環境評価を読み込めませんでした。時間をおいて再度お試しください。" }, 503);
  }
}
