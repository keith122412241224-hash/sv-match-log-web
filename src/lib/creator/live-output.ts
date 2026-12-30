import { formatJstDateTime } from "@/lib/utils";
import { newCorrelationDocument, visibleCorrelation, type CorrelationDocument } from "./correlation";
import { reviewGraph } from "./review-graph";
import type { CreatorImage } from "./model";
import type { reviewSource } from "./review-source";

export type LiveSource = ReturnType<typeof reviewSource>;
export type Edition = { source: LiveSource; error?: never; expiresAt: number | null } | { source: null; error: string; expiresAt?: never };
export type View = "tier" | "correlation";
export const viewNames = { tier: "Tier表", correlation: "相関図" };
export const scopes = {
  all: "全デッキ", tier2: "Tier 1〜2", tier3: "Tier 1〜3",
  "5": "遭遇率上位5", "8": "遭遇率上位8", "10": "遭遇率上位10"
} as const;
export type Scope = keyof typeof scopes;
export type Settings = {
  scope: Scope; strongOnly: boolean; showTitle: boolean; showNames: boolean;
  showStats: boolean; transparent: boolean;
};
export type Search = Record<string, string | string[] | undefined>;
export const scopeList = (kind: View): Scope[] => kind === "tier"
  ? ["all", "tier2", "tier3"] : ["5", "8", "10", "tier2", "tier3", "all"];

// Encode only presentation options. A URL never pins a work, edition or environment.
export function settingsFor(kind: View, query: Search = {}): Settings {
  const graph = kind === "correlation";
  return {
    scope: scopeList(kind).find(value => value === query.scope) ?? (graph ? "8" : "all"),
    strongOnly: graph && query.strong === "1",
    showTitle: query.title !== "0", showNames: query.names !== "0",
    showStats: !graph || query.stats !== "0", transparent: query.transparent === "1"
  };
}

export function displayUrl(kind: View, settings: Settings, obs = true) {
  const params = new URLSearchParams();
  if (!obs) params.set("view", kind);
  if (settings.scope !== settingsFor(kind).scope) params.set("scope", settings.scope);
  if (kind === "correlation" && settings.strongOnly) params.set("strong", "1");
  if (!settings.showTitle) params.set("title", "0");
  if (!settings.showNames) params.set("names", "0");
  if (kind === "correlation" && !settings.showStats) params.set("stats", "0");
  if (settings.transparent) params.set("transparent", "1");
  return (obs ? "/admin/obs/live/" + kind : "/admin/creator") + (params.size ? "?" + params : "");
}

export type LiveOutput = {
  kind: View; title: string; showTitle: boolean; showNames: boolean; showStats: boolean;
  images: CreatorImage[]; rows: {tier: number | null; imageIds: string[]}[];
  graph: CorrelationDocument;
};
export type Display = { output: LiveOutput | null; selected: number; message: string };

function filterDecks({ decks }: LiveSource, scope: Scope) {
  if (scope === "all") return decks;
  if (scope === "tier2" || scope === "tier3") {
    const last = scope === "tier2" ? 2 : 3;
    return decks.filter(d => d.tier !== null && d.tier <= last);
  }
  return [...decks].sort((a,b) => (b.encounterRate ?? -1) - (a.encounterRate ?? -1)
    || a.deckId.localeCompare(b.deckId)).slice(0, Number(scope));
}

export function buildDisplay(edition: Edition, kind: View, settings: Settings): Display {
  const { source } = edition;
  if (!source) return { output: null, selected: 0, message: edition.error };
  const decks = filterDecks(source, settings.scope);
  const selected = decks.length;
  if (!selected) return { output: null, selected, message: "条件に合うデッキがありません。" };
  const { showTitle, showNames, showStats } = settings;
  const title = source.environmentName + "　" + viewNames[kind] + "　" + formatJstDateTime(source.asOf) + " JST";
  const rows: LiveOutput["rows"] = [];
  let graph = newCorrelationDocument();
  let shown = decks;
  if (kind === "correlation") {
    let next = 0;
    try {
      const doc = reviewGraph(title, decks.map(d => ({ ...d, imageId: d.deckId })),
        source.pairs, settings.strongOnly, () => String(++next));
      graph = visibleCorrelation({ ...doc, showNames, showStats, showTitle });
    } catch {
      return { output: null, selected, message: "相関図を作成できません。表示範囲を絞ってください。" };
    }
    if (!graph.edges.length) return {
      output: null, selected, message: settings.strongOnly
        ? "この範囲に「かなり有利」の対面はありません。" : "この範囲に矢印で示せる対面はありません。"
    };
    const active = new Set(graph.nodes.map(n => n.imageId));
    shown = decks.filter(d => active.has(d.deckId));
  } else {
    // The confirmed publication already orders each tier by encounter rate.
    for (const tier of [1, 2, 3, 4, 5, null]) {
      const imageIds = decks.filter(d => d.tier === tier).map(d => d.deckId);
      if (imageIds.length) rows.push({ tier, imageIds });
    }
  }
  const images = shown.map(d => ({
    id: d.deckId, archetype_id: d.deckId, name: d.name, object_path: "", revision: 1,
    updated_at: source.asOf, reviewIcon: { className: d.className, card: d.card }
  }));
  return { selected, message: "", output: { kind, title, showTitle, showNames, showStats, rows, graph, images } };
}
