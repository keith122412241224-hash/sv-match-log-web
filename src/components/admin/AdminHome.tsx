import Link from "next/link";
import {
  CalendarClock, ChartNoAxesCombined, ChevronRight, CircleCheck, Images,
  Inbox, Layers3, MonitorPlay, Network, Newspaper, PenLine, Trophy, type LucideIcon
} from "lucide-react";
import { isEnvironmentInputEnabled } from "@/lib/environment-input";
import { selectInitialEnvironmentId } from "@/lib/environment-selection";
import type { Environment } from "@/types/database";
import { ObsEnvironmentSettings } from "./ObsEnvironmentSettings";

const groups: { title: string; items: [string, string, LucideIcon][] }[] = [
  { title: "総合環境評価", items: [
    ["評価を作成・編集", "/admin/environment-review", ChartNoAxesCombined],
    ["確定版の確認・会員公開", "/admin/environment-review?view=report", CircleCheck]
  ] },
  { title: "環境レポート", items: [
    ["自由記事を作成・編集", "/admin/editorial", PenLine],
    ["週次レポートの管理", "/admin/environment-review?view=reports", Newspaper]
  ] },
  { title: "制作・配信", items: [
    ["Tier表メーカー", "/admin/creator/tier", Trophy],
    ["相関図メーカー", "/admin/creator/correlation", Network],
    ["共通画像ライブラリ", "/admin/creator/images", Images],
    ["OBS表示管理", "/admin/creator/obs-sets", MonitorPlay]
  ] }
];

const arrow = <ChevronRight size={17} aria-hidden="true" className="ml-auto shrink-0 text-muted" />;

export function AdminHome({ environments, now, active, total, pending }: {
  environments: Environment[]; now: number; active: number; total: number; pending: number;
}) {
  const selected = selectInitialEnvironmentId(environments, undefined, now);
  const open = environments.filter(e => isEnvironmentInputEnabled(e, now));
  const primary = open.find(e => e.id === selected);
  const overviewLink = "flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-slate-50 focus-visible:outline-emerald-700";
  return <>
    <section aria-label="登録状況" className="grid overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-[minmax(0,1.6fr)_1fr_1fr]">
      <Link href="/admin?section=environments" prefetch={false} className={overviewLink}>
        <CalendarClock className="shrink-0 text-emerald-800" size={21} aria-hidden="true" />
        <div className="grid gap-1">
          <span className="text-xs text-muted">戦績入力を受け付けている環境</span>
          <span className="font-bold [overflow-wrap:anywhere]">{primary?.name ?? "受付中の環境なし"}{open.length > 1 && " ほか" + (open.length - 1) + "件"}</span>
        </div>{arrow}
      </Link>
      <Link href="/admin?section=decks" prefetch={false} className={overviewLink + " border-t border-slate-200 sm:border-l sm:border-t-0"}>
        <Layers3 className="shrink-0 text-emerald-800" size={21} aria-hidden="true" />
        <div className="grid gap-1"><span className="text-xs text-muted">標準デッキ</span>
          <span className="font-bold tabular-nums">有効 {active} <span className="text-sm font-medium text-muted">/ 全{total}件</span></span>
        </div>{arrow}
      </Link>
      <Link href="/admin?section=decks&deckSection=suggestions" prefetch={false} className={overviewLink + " border-t border-slate-200 sm:border-l sm:border-t-0"}>
        <Inbox className="shrink-0 text-emerald-800" size={21} aria-hidden="true" />
        <div className="grid gap-1"><span className="text-xs text-muted">デッキ候補</span>
          <span className={"font-bold tabular-nums " + (pending ? "text-amber-900" : "")}>未処理 {pending}件</span>
        </div>{arrow}
      </Link>
    </section>
    <section aria-label="運用ツール" className="grid gap-4 md:grid-cols-2">
      {groups.map(({ title, items }) => <section key={title}
        className={"rounded-xl border border-slate-200 bg-white p-4 sm:p-5" + (items.length === 4 ? " md:col-span-2" : "")}>
        <h2 className="mb-3 font-bold">{title}</h2>
        <div className={"grid gap-2" + (items.length === 4 ? " sm:grid-cols-2 lg:grid-cols-4" : "")}>
          {items.map(([label, href, Icon]) => <Link key={href} href={href} prefetch={false}
            className="group flex min-h-14 items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:border-emerald-700 hover:bg-emerald-50 focus-visible:outline-emerald-700">
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-emerald-50 text-emerald-800 group-hover:bg-emerald-100">
              <Icon size={18} aria-hidden="true" />
            </span>{label}{arrow}
          </Link>)}
        </div>
      </section>)}
    </section>
    <ObsEnvironmentSettings environments={environments} initialEnvironment={selected} />
  </>;
}
