import Link from "next/link";
import { Suspense } from "react";
import { PublishedTierList, type PublishedDeck } from "./PublishedTierList";
import { jst } from "@/lib/environment-review/publication";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Deck = PublishedDeck;
type PublicTiers = { environmentName: string; publishedAt: string; periodStart: string; periodEnd: string; decks: Deck[] };

function isDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function isDeck(value: unknown): value is Deck {
  return typeof value === "object" && value !== null &&
    "tier" in value && typeof value.tier === "number" && Number.isInteger(value.tier) && value.tier >= 1 && value.tier <= 5 &&
    "name" in value && typeof value.name === "string" && value.name.trim() !== "" &&
    "className" in value && (value.className === null || typeof value.className === "string");
}

export async function currentTiers(): Promise<PublicTiers | null> {
  try {
    const client = await createSupabaseServerClient();
    // Read the active release on each request so a stop or replacement takes effect.
    const { data, error } = await client.rpc("get_current_public_environment_tiers").abortSignal(AbortSignal.timeout(4000));
    if (error || !data || typeof data.environmentName !== "string" || !data.environmentName ||
        !isDate(data.publishedAt) || !isDate(data.periodStart) || !isDate(data.periodEnd) ||
        !Array.isArray(data.decks) || !data.decks.every(isDeck)) return null;
    return data;
  } catch {
    return null;
  }
}

export async function TierTable() {
  const summary = await currentTiers();
  if (!summary) return <p className="text-sm text-muted">総合環境評価を準備中</p>;
  return <div>
    <h3 className="break-words font-bold">{summary.environmentName}</h3>
    <p className="mt-1 text-xs leading-5 text-muted">
      会員公開 {jst(summary.publishedAt)} JST
      <span className="block sm:ml-4 sm:inline">集計 {jst(summary.periodStart)} ～ {jst(summary.periodEnd)} JST</span>
    </p>
    <PublishedTierList decks={summary.decks} linkGuides />
  </div>;
}

export function PublicTierCard({ member = false }: { member?: boolean } = {}) {
  return <section aria-labelledby="public-tier-heading" className="mx-auto max-w-6xl px-4 pb-10">
    <div className="grid min-w-0 gap-4 rounded-md border border-slate-200 bg-white p-5 sm:p-6">
      <div>
        <h2 id="public-tier-heading" className="scroll-mt-8 text-lg font-bold sm:text-xl">最新Tier表（一般公開）</h2>
        <p className="mt-2 text-sm leading-6 text-muted">SV Match Logに登録された実戦データなどをもとに、各デッキの環境での立ち位置を評価しています。</p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted">読み込み中…</p>}><TierTable /></Suspense>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Link href="/deck-guides" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-bold text-emerald-700 underline">デッキ攻略一覧</Link>
        <Link className="inline-flex min-h-11 items-center rounded-md bg-ink px-4 text-sm font-bold text-white" prefetch={false} href={member ? "/environment?tab=review" : "/login?mode=signup"}>{member ? "会員向け総合環境評価を見る" : "無料登録して詳しい環境評価を見る"}</Link>
        <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-700 underline" href="/guide#environment-review">総合環境評価の使い方</Link>
      </div>
    </div>
  </section>;
}
