import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowUpRight, CalendarDays, ClipboardList, RefreshCw, Repeat2, Users } from "lucide-react";
import { AdminPageLayout } from "@/components/AppHeader";
import { UsageTrend } from "@/components/admin/UsageTrend";
import { UsageOtherDecks } from "@/components/admin/UsageOtherDecks";
import { getIsAdmin } from "@/lib/data";
import { getAdminUsage, usageDate, usageDays, windows, type UsageSummary } from "@/lib/admin-usage";
import { formatJstDateTime, formatPercent } from "@/lib/utils";

export const metadata = { title: "利用状況", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const metrics = [
  ["users", "戦績登録者", "人", Users],
  ["matches", "戦績登録件数", "件", ClipboardList],
  ["multiDay", "2日以上登録", "人", Repeat2],
  ["fourDays", "4日以上登録", "人", CalendarDays]
] as const;

const segments = [
  ["first", "初回", "初めて戦績を登録", "bg-sky-600"],
  ["continuing", "継続", "前期間にも登録", "bg-emerald-600"],
  ["returning", "復帰", "前期間は登録なし、さらに前に登録あり", "bg-amber-500"]
] as const;

const number = (n: number) => n.toLocaleString("ja-JP");
const shortDate = (s: string) => s.replaceAll("-", "/");
const panel = "min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";

function Overview({ data }: { data: UsageSummary }) {
  const { asOf, days, current, previous, today, daily } = data;
  const date = (n: number) => shortDate(usageDate(asOf, n));
  const retention = previous.users ? formatPercent(current.continuing * 100 / previous.users) : "—";
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <div className="grid gap-1 tabular-nums">
        <p className="font-bold">{date(-days)} 〜 {date(-1)}</p>
        <p className="text-xs text-muted">比較　{date(-2 * days)} 〜 {date(-days - 1)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-emerald-50 px-3 py-2 text-emerald-900">
        <span className="text-xs font-bold">本日</span>
        <strong className="tabular-nums">{number(today.users)}人・{number(today.matches)}件</strong>
        <time className="text-xs" dateTime={asOf}>{formatJstDateTime(asOf)} 時点</time>
      </div>
    </div>
    <section aria-label="期間の集計" className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
      {metrics.map(([key, title, unit, Icon]) => {
        const diff = current[key] - previous[key];
        return <div key={key} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold text-muted sm:text-sm">
            <Icon aria-hidden="true" className="shrink-0 text-emerald-800" size={16} />{title}
          </h2>
          <div className="mt-2 break-words text-2xl font-bold tabular-nums sm:text-3xl">
            {number(current[key])}<span className="ml-1 text-sm font-medium">{unit}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums">
            <span className="text-muted">前期 {number(previous[key])}{unit}</span>
            <span className={"font-semibold " + (diff > 0 ? "text-emerald-800" : diff < 0 ? "text-rose-700" : "text-muted")}>
              {diff === 0 ? "増減なし" : (diff > 0 ? "+" : "") + number(diff) + unit}
            </span>
          </div>
        </div>;
      })}
    </section>
    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
      <UsageTrend key={days + daily[0].date} daily={daily} />
      <section className={panel}>
        <h2 className="font-bold">登録者の内訳</h2>
        {current.users > 0 ? <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          {segments.map(([key, , , color]) => current[key] > 0 && <span key={key} className={color} style={{ flex: current[key] }} />)}
        </div> : <p className="mt-3 text-sm text-muted">この期間の戦績登録はありません。</p>}
        <dl className="mt-2 divide-y divide-slate-100">
          {segments.map(([key, title, description, color]) => <div key={key} className="flex items-start justify-between gap-2 py-3">
            <dt className="grid gap-1 text-sm">
              <span className="flex items-center gap-2 font-bold"><span aria-hidden="true" className={"size-2.5 rounded-full " + color} />{title}</span>
              <span className="text-xs text-muted">{description}</span>
            </dt>
            <dd className="shrink-0 text-right tabular-nums">
              <strong>{number(current[key])}人</strong>
              <span className="block text-xs text-muted">前期 {number(previous[key])}人</span>
            </dd>
          </div>)}
        </dl>
        <div className="mt-1 rounded-lg bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
            前期からの継続率<span className="text-xl tabular-nums">{retention}</span>
          </div>
          <p className="mt-1 text-xs text-muted">{previous.users
            ? "前期の" + number(previous.users) + "人のうち、今期も" + number(current.continuing) + "人が登録"
            : "前期の登録者がいないため算出できません。"}</p>
        </div>
      </section>
    </div>
    {data.otherDecks && <UsageOtherDecks rows={data.otherDecks} matches={current.matches} />}
    <details className="group rounded-lg border border-slate-200 bg-white px-4 text-sm">
      <summary className="cursor-pointer py-3 font-semibold">集計方法と対象範囲</summary>
      <ul className="mb-4 grid list-disc gap-2 pl-5 leading-6 text-muted">
        <li>対戦日時ではなく、サーバーに戦績を保存した日時を日本時間で集計します。昨日までの{days}日間と、その直前の{days}日間を比較します。本日分は別枠です。</li>
        <li>全環境・全ランクの登録を対象に、同じ会員は期間内に1人と数えます。初回は残っている戦績の最初の登録です。会員登録日とは異なります。</li>
        <li>同じ日に何件登録しても登録日数は1日です。連続していない日も数えます。4日以上の人は2日以上にも含まれます。</li>
        {data.otherDecks && <li>両側が「その他」のときは、使用デッキと相手デッキに各1件を数えます。クラスを特定できない過去の記録は、全体の件数にのみ含めます。</li>}
        <li>ゲストの端末内の記録は対象外です。取り込んだ戦績は保存日時で数え、削除した戦績は過去分も含めて除きます。</li>
      </ul>
    </details>
  </>;
}

export default async function AdminUsagePage({ searchParams }: { searchParams: Promise<{ days?: string | string[] }> }) {
  if (!await getIsAdmin()) redirect("/");
  const days = usageDays((await searchParams).days);
  const data = await getAdminUsage(days);
  return <AdminPageLayout className="min-h-screen bg-surface px-3 py-4 text-ink sm:px-5 sm:py-6">
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Link prefetch={false} href="/admin" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-emerald-800 hover:underline">
          <ArrowLeft size={16} aria-hidden="true" />管理ホーム
        </Link>
        <form action="/admin/usage" method="get">
          <input type="hidden" name="days" value={days} />
          <button className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold hover:bg-slate-50">
            <RefreshCw size={15} aria-hidden="true" />{data ? "更新" : "再読み込み"}
          </button>
        </form>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">利用状況</h1>
          <p className="mt-1 text-sm text-muted">全環境の戦績登録 · 昨日まで（日本時間）</p>
        </div>
        <nav aria-label="集計期間" className="grid w-full grid-cols-3 rounded-lg border border-slate-200 bg-white p-1 sm:w-auto">
          {windows.map(value => <Link key={value} href={"/admin/usage?days=" + value} prefetch={false}
            aria-current={value === days ? "page" : undefined}
            className="grid min-h-11 place-items-center rounded-md px-2 text-sm font-bold text-muted hover:bg-slate-100 aria-[current=page]:bg-ink aria-[current=page]:text-white sm:px-5">{value}日間</Link>)}
        </nav>
      </div>
      {data ? <Overview data={data} /> : <div role="alert" className={panel}>
        <p className="font-bold">利用状況を取得できませんでした。</p>
        <p className="mt-1 text-sm text-muted">時間をおいて「再読み込み」をお試しください。</p>
      </div>}
      <section className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        <h2 className="font-bold">アクセス解析</h2>
        {[
          ["訪問者・PV", "https://vercel.com/svmatchlog/sv-match-log-web/analytics"],
          ["Google 検索流入", "https://search.google.com/search-console/performance/search-analytics?resource_id=https%3A%2F%2Fsv-match-log-web.vercel.app%2F"]
        ].map(([label, url]) => <a key={label} href={url} target="_blank" rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1 font-semibold text-emerald-800 hover:underline">
          {label}<ArrowUpRight size={15} aria-hidden="true" /><span className="sr-only">（別タブ）</span>
        </a>)}
      </section>
    </div>
  </AdminPageLayout>;
}
