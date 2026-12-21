import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { CardSearch } from "./CardSearch";

export const metadata = publicPageMetadata("/cards", "シャドバWBのカード検索｜SV Match Log",
  "カード名や読み方、能力キーワードでシャドバWBのカードを検索。クラス、コスト、収録パックなどで絞り込み、カード画像と能力全文をその場で確認できます。");

export default function CardsPage() {
  return <PublicEnvironmentPage current="/cards" title="カード検索" related="/matchups"
    description="カード名・よみがな・能力キーワードで検索。カードをタップすると能力全文を読めます。">
    <CardSearch />
  </PublicEnvironmentPage>;
}
