import { deckComparison } from "./deck-comparison";
import { articleImageUrl } from "./editorial-article";

export const guideSlug = "2026-12-12-d054cdc0-c782-4dd4-8359-ba4b1bfa5805";
const firstSlug = "2026-12-05-1e27dfab-7304-40a0-923c-740f80610e51";

// Keep the original publication URL and date, including the guide published on Dec 13.
export function reportCover(report: { slug: string; cover?: string | null }) {
  if (report.slug === guideSlug) return "/report-media/2026-12-12/cover.webp";
  if (report.slug === firstSlug) return "/report-media/2026-12-05/cover.webp";
  if (report.slug === deckComparison.slug) return deckComparison.cover;
  return report.cover ? articleImageUrl(report.cover) : null;
}

export function videoSummary<T extends {slug: string; summary: string}>(row: T): T {
  if (row.slug !== guideSlug) return row;
  return { ...row, summary: "4万エーテル以内で一から組むなら、兎ビショップか実験体ウィッチ。カードが揃っているならミッドレンジナイトメアもおすすめです。強さ・流行度、次のローテ落ち、生成コストの3つの観点で19デッキを比べました。" };
}
