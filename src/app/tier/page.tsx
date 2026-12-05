import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { TierTable } from "@/components/environment/PublicTierCard";
import { publicPageMetadata } from "@/lib/public-page-metadata";

const description = "シャドバWBの最新環境で各デッキがどのTierに位置するかを、SV Match Logの公開評価で確認できます。対象環境、集計期間、公開日時を掲載します。";
export const metadata = publicPageMetadata("/tier", "シャドバWBの最新Tier表・デッキ評価｜SV Match Log", description);
export const dynamic = "force-dynamic";

export default function TierPage() {
  return <PublicEnvironmentPage title="シャドバWBの最新Tier表" description={description} related="/meta">
    <section className="rounded-md border border-slate-200 bg-white p-5 sm:p-6">
      <h2 className="mb-4 text-xl font-bold">公開中の総合環境評価</h2>
      <TierTable />
    </section>
    <section className="space-y-2 text-sm leading-7 text-muted">
      <h2 className="text-lg font-bold text-ink">Tierの読み方と評価方法</h2>
      <p>Tier 1は環境の中心となるデッキです。Tier 2から4は上位・中堅・下位を表し、Tier 5には評価材料が少ないデッキも含まれます。</p>
      <p>登録された対戦の遭遇率・勝率や相性、直近の変化、公開資料をもとに管理者が評価を確認して公開します。投稿者のランク帯や使用デッキには偏りがあり、対戦数が少ないデッキほど評価が変わりやすくなります。</p>
    </section>
  </PublicEnvironmentPage>;
}
