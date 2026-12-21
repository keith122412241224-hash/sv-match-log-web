import { BarChart3, Grid3X3, Newspaper, Search, Trophy } from "lucide-react";
import Link from "next/link";

export function PublicEnvironmentNav({ landing = false, current }: { landing?: boolean; current?: string }) {
  const home = current === "/";
  const links = [
    { label: "最新Tier表", short: "Tier表", href: landing ? "#public-tier-heading" : "/?view=tier#public-tier-heading", icon: Trophy },
    { label: "環境データ", href: "/meta", icon: BarChart3 },
    { label: "環境相性表", short: "相性表", href: "/matchups", icon: Grid3X3 },
    { label: "環境レポート", short: "レポート", href: "/reports", icon: Newspaper },
    { label: "カード検索", href: "/cards", icon: Search }
  ];
  return (
    <nav aria-label="環境分析とカード検索" className="border-t border-slate-100">
      <div className={"mx-auto grid grid-cols-5 px-1 py-1 sm:px-4 " + (landing || home ? "max-w-6xl" : "max-w-4xl")}>
        {links.map(({ label, short, href, icon: Icon }) => (
          <Link key={href} href={href} prefetch={false} aria-label={label} aria-current={current === href ? "page" : undefined}
            className="flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-md py-1.5 whitespace-nowrap text-[11px] font-bold aria-[current=page]:bg-slate-100 aria-[current=page]:underline hover:bg-slate-100 min-[350px]:text-xs sm:flex-row sm:gap-2 sm:text-sm">
            <Icon size={18} className="text-emerald-700" aria-hidden="true" />
            {short ? <><span className="sm:hidden">{short}</span><span className="hidden sm:inline">{label}</span></> : label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
