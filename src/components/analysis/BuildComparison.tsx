import { calculateWinRate } from "@/lib/analytics";
import type { BuildStat } from "@/lib/analysis-builds";
import { LOW_SAMPLE_THRESHOLD } from "@/lib/constants";
import { formatPercent } from "@/lib/utils";

function Counts({ total, wins }: Pick<BuildStat, "total" | "wins">) {
  return <>
    <td>{total}</td>
    <td>{wins}</td>
    <td className="pr-2 font-bold">{formatPercent(calculateWinRate(wins, total))}</td>
  </>;
}

export function BuildComparison({ deck, rows }: { deck: string; rows: BuildStat[] }) {
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const wins = rows.reduce((sum, row) => sum + row.wins, 0);
  return <div className="my-2 overflow-hidden rounded-md border border-slate-200 bg-white text-ink">
    <div className="flex flex-wrap items-center justify-between gap-1 px-2 py-2">
      <h3 className="text-sm font-bold">構築別戦績</h3>
      <span className="text-xs text-muted">自分の使用時のみ</span>
    </div>
    <div className="max-h-96 overflow-auto" tabIndex={rows.length > 8 ? 0 : undefined}>
      <table className="w-full text-right text-xs tabular-nums sm:text-sm [&_th]:py-2 [&_td]:whitespace-nowrap [&_td]:pl-2">
        <caption className="sr-only">{deck}の構築ごとの戦績</caption>
        <thead className="sticky top-0 bg-slate-50 text-muted">
          <tr>
            <th scope="col" className="pl-2 text-left">構築名</th>
            <th scope="col" className="whitespace-nowrap pl-2">対戦数</th>
            <th scope="col" className="whitespace-nowrap pl-2">勝利数</th>
            <th scope="col" className="whitespace-nowrap pl-2 pr-2">勝率</th>
          </tr>
        </thead>
        <tbody>{rows.map(row => <tr key={row.buildId ?? "none"} className="border-t border-slate-200">
          <th scope="row" className="pl-2 text-left font-medium [overflow-wrap:anywhere]">
            {row.name ?? "構築指定なし"}
            {row.archived && <span className="ml-1 text-xs text-muted">非表示</span>}
          </th>
          <Counts {...row} />
        </tr>)}</tbody>
        <tfoot className="sticky bottom-0 bg-emerald-50 font-bold text-emerald-900">
          <tr><th scope="row" className="pl-2 text-left">合計</th><Counts total={total} wins={wins} /></tr>
        </tfoot>
      </table>
    </div>
    {rows.some(row => row.total > 0 && row.total < LOW_SAMPLE_THRESHOLD) &&
      <p className="p-2 text-xs text-muted">{LOW_SAMPLE_THRESHOLD}戦未満の勝率は参考値です。</p>}
  </div>;
}
