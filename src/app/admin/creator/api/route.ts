import { NextResponse } from "next/server";
import { CreatorError, creatorClient } from "@/lib/creator/server";

// Old editor tabs must not upload images or change stored work after retirement.
async function retired() {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    await creatorClient();
  } catch (error) {
    return NextResponse.json({ error: "管理者でログインしてください。" }, {
      status: error instanceof CreatorError ? error.status : 503, headers
    });
  }
  return NextResponse.json({
    error: "手動での作成・保存は終了しました。管理画面の「Tier表・相関図」を開いてください。"
  }, { status: 410, headers });
}
export { retired as GET, retired as POST };
