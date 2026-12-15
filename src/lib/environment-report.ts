import type { PublishedDeck } from "@/components/environment/PublishedTierList";
export type ReportCopy = { title: string; summary: string; overview: string; highlights: string };
export type ReportRank = {name: string; rate: number};
export type ReportFacts = {
  environment: string; start: string; end: string; tierStart: string; total: number;
  encounters: ReportRank[]; wins: ReportRank[]; tiers: PublishedDeck[];
};
export type ReportSummary = Pick<ReportCopy, "title" | "summary"> & {
  slug: string; environment: string; publishedAt: string; updatedAt: string; cover?: string | null;
};
export type PublishedReport = ReportCopy & {slug: string; facts: ReportFacts; publishedAt: string; updatedAt: string};
export type ReportEntry = {edition: string; slug: string; title: string; active: boolean; revoked: boolean};
export type ReportEditor = {
  slug: string; edition: string; run: string; sourceAt: string; facts: ReportFacts; draft: ReportCopy;
  revision: number; active: boolean; revoked: boolean; publishedAt: string | null; sourceOverview: string | null;
  history: {revision: number; action: string; at: string}[];
};
