import Link from "next/link";
import { Suspense } from "react";
import { ClassIcon } from "@/components/ClassIcon";
import { jst, tierLabel } from "@/lib/environment-review/publication";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const tierNames = ["環境トップ", "環境上位", "環境中堅", "環境下位", "環境下位・評価材料不足"];
type Deck = { tier: number; name: string; className: string | null };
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
  const delayed = Date.now() - Date.parse(summary.periodEnd) > 36 * 3600000;
  return <div>
    <h3 className="break-words font-bold">{summary.environmentName}</h3>
    <p className="mt-1 text-xs leading-5 text-muted">
      {delayed && <strong className="mr-2 text-amber-900">更新遅延</strong>}
      会員公開 {jst(summary.publishedAt)} JST
      <span className="block sm:ml-4 sm:inline">集計 {jst(summary.periodStart)} ～ {jst(summary.periodEnd)} JST</span>
    </p>
    <dl className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
      {tierNames.map((label, index) => {
        const tier = index + 1;
        const decks = summary.decks.filter(deck => deck.tier === tier);
        return <div key={tier} className="grid grid-cols-[5rem_minmax(0,1fr)] items-start gap-3 py-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
          <dt><strong>{tierLabel(tier)}</strong><span className="block text-xs text-muted">{label}</span></dt>
          <dd className="flex min-w-0 flex-wrap items-center gap-2">
            {decks.map((deck, position) => <span key={position} className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-sm font-semibold">
              {deck.className && <ClassIcon className={deck.className} size={24} />}
              <span className="min-w-0 break-all">{deck.name}</span>
            </span>)}
            {decks.length === 0 && <span className="py-1 text-sm text-muted">該当なし</span>}
          </dd>
        </div>;
      })}
    </dl>
  </div>;
}

export function PublicTierCard() {
  return <section aria-labelledby="public-tier-heading" className="mx-auto max-w-6xl px-4 pb-10">
    <div className="grid min-w-0 gap-4 rounded-md border border-slate-200 bg-white p-5 sm:p-6">
      <div>
        <h2 id="public-tier-heading" className="text-xl font-bold">最新の総合環境評価</h2>
        <p className="mt-2 text-sm leading-6 text-muted">SV Match Logに登録された実戦データなどをもとに、各デッキの環境での立ち位置を評価しています。</p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted">読み込み中…</p>}><TierTable /></Suspense>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Link className="inline-flex min-h-11 items-center rounded-md bg-ink px-4 text-sm font-bold text-white" href="/login?mode=signup">無料登録して詳しい環境評価を見る</Link>
        <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-700 underline" href="/guide#environment-review">総合環境評価の使い方</Link>
      </div>
    </div>
  </section>;
}
