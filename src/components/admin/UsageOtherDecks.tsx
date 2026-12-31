import { ClassIcon } from "@/components/ClassIcon";
import type { OtherDeckUsage } from "@/lib/admin-usage";
import { formatPercent } from "@/lib/utils";

function Share({ count, total }: { count: number; total: number }) {
  const percent = total ? count * 100 / total : null;
  return <td className="py-2 pl-1 lg:pl-10">
    <div className="flex flex-col items-end justify-end gap-x-3 sm:flex-row sm:items-center">
      {percent !== null && <span aria-hidden="true" className="hidden h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100 lg:block">
        <span className="block h-full rounded-full bg-emerald-600" style={{ width: percent + "%" }} />
      </span>}
      <strong className="sm:w-16">{percent === null ? "—" : formatPercent(percent)}</strong>
      <span className="break-words text-xs text-muted sm:w-28">{count.toLocaleString("ja-JP")} / {total.toLocaleString("ja-JP")}件</span>
    </div>
  </td>;
}

export function UsageOtherDecks({ rows, matches }: { rows: OtherDeckUsage[]; matches: number }) {
  return <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
    <h2 className="font-bold">クラス別の「その他」</h2>
    <p className="mt-1 text-xs leading-5 text-muted sm:text-sm">各クラスの登録件数に占める割合です。合計は全戦績から算出します。</p>
    <table aria-label="クラス別のその他登録件数と割合" className="mt-3 w-full table-fixed text-right text-xs tabular-nums sm:text-sm">
      <thead className="text-muted">
        <tr>
          <th scope="col" className="w-1/4 py-2 text-left">クラス</th>
          <th scope="col">使用デッキ</th>
          <th scope="col">相手デッキ</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(row => <tr key={row.className} className="border-t border-slate-100">
          <th scope="row" className="text-left font-medium">
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="hidden sm:inline-flex"><ClassIcon className={row.className} size={24} /></span>
              {row.className}
            </span>
          </th>
          <Share count={row.my} total={row.myTotal} />
          <Share count={row.opponent} total={row.opponentTotal} />
        </tr>)}
      </tbody>
      <tfoot className="border-t border-slate-200">
        <tr>
          <th scope="row" className="text-left">合計</th>
          <Share count={rows.reduce((n, row) => n + row.my, 0)} total={matches} />
          <Share count={rows.reduce((n, row) => n + row.opponent, 0)} total={matches} />
        </tr>
      </tfoot>
    </table>
  </section>;
}
