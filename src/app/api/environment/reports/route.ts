import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/data";
import { listReports } from "@/lib/public-reports";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  const user = await getCurrentUser();
  if (user?.is_anonymous !== false) return NextResponse.json({ error: "会員ログインが必要です。" }, { status: 401, headers });
  try {
    return NextResponse.json(await listReports(), { headers });
  } catch {
    return NextResponse.json({ error: "環境レポートを取得できませんでした。" }, { status: 503, headers });
  }
}
