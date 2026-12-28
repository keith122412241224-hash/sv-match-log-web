import Link from "next/link";
import { DeckIcon, DeckLabel } from "@/components/ClassIcon";
import { PublicEnvironmentPage } from "@/components/environment/PublicEnvironmentPage";
import { currentTiers } from "@/components/environment/PublicTierCard";
import { guides, checkedOn, isHistoricalGuide } from "@/data/deck-guides";
import { SHADOWVERSE_CLASSES } from "@/lib/constants";
import { guideTier } from "@/lib/deck-guide-data";
import { guideNames, guideSlugs } from "@/lib/deck-guide-paths";
import { deckPortrait } from "@/lib/deck-portraits";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import "./guides.css";

const description = "クラスからデッキを選んで、40枚のレシピ、マリガン、立ち回り、対策を確認できます。";
export const metadata = publicPageMetadata("/deck-guides", "シャドバWBのデッキ別攻略・レシピ一覧｜SV Match Log", description);
export const dynamic = "force-dynamic";

export default async function GuidesPage() {
  const tiers = await currentTiers();
  const historicalCount = guideNames.filter(name => isHistoricalGuide(guides[name])).length;
  const dates = guideNames.map(name => guides[name].checkedOn ?? checkedOn).sort();
  const first = dates[0], last = dates[dates.length - 1];
  const checkedDates = (first === last ? first : first + "～" + last).replaceAll("-", "/");
  return <PublicEnvironmentPage current="/deck-guides" title="デッキ別攻略" description={description} related="/meta">
    <div className="dg">
      <div className="dg-sub">第11弾で使用可能 {guideNames.length - historicalCount}件・旧構築 {historicalCount}件　確認日 {checkedDates}{tiers && <span>　Tierは{tiers.environmentName}の公開評価</span>}</div>
      <nav className="dg-tabs" aria-label="クラスを選ぶ">
        {SHADOWVERSE_CLASSES.map((leader, i) => <a key={leader} href={"#class-" + i}>{leader}</a>)}
      </nav>
      {SHADOWVERSE_CLASSES.map((leader, i) => <section key={leader} id={"class-" + i} className="dg-group">
        <h2>{leader}</h2>
        <ul className="dg-index">
          {guideNames.filter(name => deckPortrait(name)?.leader === leader)
            .sort((a, b) => Number(isHistoricalGuide(guides[a])) - Number(isHistoricalGuide(guides[b])))
            .map(name => {
                const tier = guideTier(name, tiers);
                return <li key={name}><Link href={"/deck-guides/" + guideSlugs[name]} prefetch={false}>
                  <DeckIcon name={name} size={44} />
                  <strong><DeckLabel name={name} className={leader} /></strong>
                  {isHistoricalGuide(guides[name]) ? <span className="dg-old">旧構築</span> : tier && <span className="dg-tag">Tier {tier}</span>}
                  <span aria-hidden="true" className="dg-arrow">›</span>
                </Link></li>;
              })}
        </ul>
      </section>)}
      <Link className="dg-link" href="/?view=tier#public-tier-heading" prefetch={false}>最新Tier表を見る</Link>
    </div>
  </PublicEnvironmentPage>;
}
