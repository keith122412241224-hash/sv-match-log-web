import { isOtherDeck } from "@/lib/other-decks";
import { timestampMicros } from "@/lib/postgres-timestamp";
import { deckTrend, encounterRate, winRate } from "@/lib/environment-dashboard";
import { DASHBOARD_PERIODS, type DashboardSelectionV4 } from "@/lib/environment-dashboard-period";
import { normalizeRankSelection, serializeRankSelection, type RankSelection } from "@/lib/rank-selection";

type Metric<T> = ({ status: "available" } & T) | ({ status: "no_data" } & { [K in keyof T]: null });
type Total = Metric<{ totalMatches: number }>;
type Encounter = Metric<{ count: number }>;
type Winrate = Metric<{ targetRegistrations: number; evaluationCount: number; wins: number }>;
type DeckPeriod = { encounter: Encounter; winrate: Winrate };
type DashboardPeriod = { start: string; end: string; total: Total };
type FixedWindow = {
  period: Exclude<DashboardSelectionV4["period"], "all">; comparison: "previous_period" | "partial_period";
  current: DashboardPeriod; previous: DashboardPeriod;
  decks: { key: string; name: string; className: string | null; current: DeckPeriod; previous: DeckPeriod }[];
};
type AllWindow = {
  period: "all"; comparison: "not_applicable";
  current: { start: string | null; end: string; total: Total }; previous: null;
  decks: { key: string; name: string; className: string | null; current: DeckPeriod; previous: null }[];
};
export type EnvironmentDashboardV4 = {
  version: 4; environmentStart?: string; environmentId: string; rankFilters: RankSelection;
  aggregatedAt: string; dataThrough: string; endSource: "now" | "configured";
} & (FixedWindow | AllWindow);

function invalid(): never { throw new Error("環境データの形式が不正です。"); }
function object(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid();
  const v = value as Record<string, unknown>;
  if (Object.keys(v).length !== keys.length || keys.some(k => !Object.hasOwn(v, k))) return invalid();
  return v;
}
const uuid = (v: unknown): v is string => typeof v === "string" && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(v);
function timestamp(v: unknown): string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(v) || !Number.isFinite(Date.parse(v))) return invalid();
  // Date.parse accepts impossible calendar dates such as February 30 by rolling them forward.
  const wall = v.slice(0, 19);
  if (new Date(wall + "Z").toISOString().slice(0, 19) !== wall) return invalid();
  return v;
}
function metric(value: unknown, fields: string[]) {
  const v = object(value, ["status", ...fields]);
  if (!["available", "no_data"].includes(v.status as string)) return invalid();
  for (const key of fields) {
    if (v.status === "available" ? !Number.isSafeInteger(v[key]) || (v[key] as number) < 0 : v[key] !== null) return invalid();
  }
  return v;
}
function period(value: unknown, unbounded = false) {
  const v = object(value, ["start", "end", "total"]);
  const total = metric(v.total, ["totalMatches"]) as Total;
  if (total.status === "available" && total.totalMatches! < 1) return invalid();
  if (unbounded && v.start !== null) return invalid();
  return { start: unbounded ? null : timestamp(v.start), end: timestamp(v.end), total };
}
function deckPeriod(value: unknown, total: Total): DeckPeriod {
  const v = object(value, ["encounter", "winrate"]);
  const encounter = metric(v.encounter, ["count"]) as Encounter;
  const winrate = metric(v.winrate, ["targetRegistrations", "evaluationCount", "wins"]) as Winrate;
  if (total.status !== "available" && (encounter.status !== total.status || winrate.status !== total.status)) return invalid();
  if (encounter.status === "available" && (encounter.count! < 1 || encounter.count! > total.totalMatches!)) return invalid();
  if (winrate.status === "available") {
    const { targetRegistrations: r, evaluationCount: e, wins: w } = winrate;
    if (r! < 1 || r! > total.totalMatches! || e! < r! || e! > 2 * r! || w! > e!) return invalid();
    if (encounter.status === "available" && encounter.count! > r!) return invalid();
  }
  if (encounter.status === "available" && winrate.status !== "available") return invalid();
  return { encounter, winrate };
}
export function parseEnvironmentDashboardV4(value: unknown, selection: DashboardSelectionV4): EnvironmentDashboardV4 {
  const hasOpening = value !== null && typeof value === "object" && Object.hasOwn(value, "environmentStart");
  const v = object(value, [...(hasOpening ? ["environmentStart"] : []), "version", "period", "rankFilters", "environmentId", "aggregatedAt", "dataThrough", "endSource", "comparison", "current", "previous", "decks"]);
  const ranks = normalizeRankSelection(v.rankFilters);
  if (v.version !== 4 || !DASHBOARD_PERIODS.some(p => p.value === v.period)
    || JSON.stringify(v.rankFilters) !== JSON.stringify(ranks) || serializeRankSelection(ranks) !== serializeRankSelection(selection.ranks)
    || !uuid(v.environmentId) || v.environmentId !== selection.environment || v.period !== selection.period) return invalid();
  const aggregatedAt = timestamp(v.aggregatedAt), dataThrough = timestamp(v.dataThrough);
  const through = timestampMicros(dataThrough), at = timestampMicros(aggregatedAt);
  const halfHour = BigInt(1800000000);
  if (!["now", "configured"].includes(v.endSource as string) || through > at) return invalid();
  if (v.endSource === "now" && (through % halfHour !== BigInt(0) || at >= through + halfHour)) return invalid();

  // During rollout the pre-migration RPC still returns fixed windows (and NULL for all-time).
  const environmentStart = hasOpening ? timestamp(v.environmentStart) : undefined;
  const opening = environmentStart === undefined ? null : timestampMicros(environmentStart);
  const all = selection.period === "all";
  const current = period(v.current, all && !hasOpening), previous = all ? null : period(v.previous);
  if (timestampMicros(current.end) !== through || (all && v.previous !== null)) return invalid();
  function checkStart(window: ReturnType<typeof period>, requested: bigint | null, end: bigint) {
    const lower = opening !== null && (requested === null || opening > requested) ? opening : requested;
    const start = lower !== null && lower > end ? end : lower;
    if ((window.start === null ? null : timestampMicros(window.start)) !== start ||
      (start === end && window.total.status !== "no_data")) invalid();
  }
  const hours = DASHBOARD_PERIODS.find(p => p.value === selection.period)!.hours;
  const span = hours === null ? null : BigInt(hours * 3600000000);
  checkStart(current, span === null ? null : through - span, through);
  let comparison = "not_applicable";
  if (span !== null && previous) {
    const boundary = through - span;
    if (timestampMicros(previous.end) !== boundary) return invalid();
    checkStart(previous, boundary - span, boundary);
    comparison = opening !== null && opening > boundary - span ? "partial_period" : "previous_period";
  }
  if (v.comparison !== comparison) return invalid();
  if (!Array.isArray(v.decks)) return invalid();
  const seen = new Set<string>();
  const decks = v.decks.map(value => {
    const d = object(value, ["key", "name", "className", "current", "previous"]);
    if ((!uuid(d.key) && d.key !== "unclassified") || typeof d.name !== "string" || !d.name.trim()
      || (d.className !== null && typeof d.className !== "string") || seen.has(d.key as string)) return invalid();
    if (d.key === "unclassified" && (d.name !== "未分類" || d.className !== null)) return invalid();
    seen.add(d.key as string);
    if (all && d.previous !== null) return invalid();
    return { key: d.key as string, name: d.name, className: d.className as string | null,
      current: deckPeriod(d.current, current.total), previous: all ? null : deckPeriod(d.previous, previous!.total) };
  });
  if (!seen.has("unclassified")) return invalid();
  for (const label of ["current", "previous"] as const) {
    if (label === "previous" && all) continue;
    const total = label === "current" ? current.total : previous!.total;
    const count = decks.filter(d => d[label]!.encounter.status === "available").reduce((sum, d) => sum + d[label]!.encounter.count!, 0);
    if (total.status === "available" && count > total.totalMatches!) return invalid();
  }
  return { version: 4, ...(environmentStart ? { environmentStart } : {}), endSource: v.endSource, comparison: v.comparison, period: selection.period, rankFilters: ranks, environmentId: selection.environment,
    aggregatedAt, dataThrough, current, previous, decks } as EnvironmentDashboardV4;
}


export function buildEnvironmentViewV4(data: EnvironmentDashboardV4) {
  // Keep all registrations in the denominator and the standard side’s wins.
  const rows = data.decks.filter(d => d.key !== "unclassified" && !isOtherDeck(d.name) && d.current.winrate.status === "available" && d.current.winrate.targetRegistrations! > 0)
    .map(d => ({ ...d, encounterRate: d.current.encounter.status === "no_data" && data.current.total.status === "available" ? 0 : encounterRate(d.current.encounter, data.current.total),
      winRate: winRate(d.current.winrate), trend: data.comparison !== "partial_period" && d.previous && data.previous ? deckTrend({ ...d, previous: d.previous }, data.current.total, data.previous.total) : null }));
  const stable = (a: { key: string }, b: { key: string }) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  return {
    rows,
    encounters: rows.filter(d => d.current.encounter.status === "available" && d.encounterRate !== null).sort((a, b) => b.encounterRate! - a.encounterRate! || stable(a, b)).slice(0, 5),
    wins: rows.filter(d => d.winRate !== null && d.current.winrate.targetRegistrations! >= 10)
      .sort((a, b) => b.winRate! - a.winRate! || b.current.winrate.targetRegistrations! - a.current.winrate.targetRegistrations! || stable(a, b)).slice(0, 5),
    increases: rows.filter(d => d.trend?.state === "increase").sort((a, b) => b.trend!.delta! - a.trend!.delta! || stable(a, b)).slice(0, 3),
    decreases: rows.filter(d => d.trend?.state === "decrease").sort((a, b) => a.trend!.delta! - b.trend!.delta! || stable(a, b)).slice(0, 3)
  };
}
