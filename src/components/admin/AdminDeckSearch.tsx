import Link from "next/link";
import { Search, X } from "lucide-react";
import { ClassIcon } from "@/components/ClassIcon";
import { Input, Select } from "@/components/Field";
import { SHADOWVERSE_CLASSES } from "@/lib/constants";

export function AdminDeckSearch({ query, classFilter, active, count, total }: {
  query: string; classFilter: string; active: string; count: number; total: number;
}) {
  return <section className="grid gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-bold">標準デッキ一覧 <span className="ml-1 text-sm font-medium tabular-nums text-muted">{count} / {total}件</span></h2>
      {(query || active || classFilter) && <Link href="/admin?section=decks" prefetch={false}
        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4">
        <X size={16} aria-hidden="true"/>絞り込みを解除
      </Link>}
    </div>
    <form action="/admin" method="get" className="grid gap-3" role="search" aria-label="標準デッキ">
      <input type="hidden" name="section" value="decks" />
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[1fr_12rem_auto]">
        <Input type="search" className="col-span-2 sm:col-span-1" name="q" aria-label="デッキ名で検索" placeholder="デッキ名で検索" defaultValue={query} />
        <Select name="active" aria-label="有効・無効の絞り込み" defaultValue={active}>
          <option value="">有効・無効すべて</option>
          <option value="active">有効のみ</option>
          <option value="inactive">無効のみ</option>
        </Select>
        <button name="class" value={classFilter} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-ink px-4 text-sm font-bold text-white" type="submit">
          <Search size={16} aria-hidden="true" />絞り込み
        </button>
      </div>
      <div className="grid grid-cols-4 gap-1.5 lg:grid-cols-8" role="group" aria-label="クラスで絞り込み">
        {["", ...SHADOWVERSE_CLASSES].map(name => (
          <button key={name} type="submit" name="class" value={name} aria-pressed={classFilter === name}
            className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-md border border-slate-200 p-1 text-xs font-semibold hover:bg-slate-50 aria-pressed:border-emerald-700 aria-pressed:bg-emerald-50 aria-pressed:text-emerald-900 sm:flex-row">
            {name && <span aria-hidden="true"><ClassIcon className={name} size={22} /></span>}
            {name || "全クラス"}
          </button>
        ))}
      </div>
    </form>
  </section>;
}
