import { BarChart3, Grid3X3, Newspaper, Trophy } from "lucide-react";
import Link from "next/link";

export function PublicEnvironmentNav({ landing = false, current }: { landing?: boolean; current?: string }) {
  const links = [
    { label: "最新Tier表", href: landing ? "#public-tier-heading" : "/?view=tier#public-tier-heading", icon: Trophy },
    { label: "環境データ", href: "/meta", icon: BarChart3 },
    { label: "環境相性表", href: "/matchups", icon: Grid3X3 },
    { label: "環境レポート", href: "/reports", icon: Newspaper }
  ];
  return (
    <nav aria-label="最新の環境分析" className="border-t border-slate-100">
      <div className={"mx-auto grid grid-cols-4 px-1 py-1 sm:px-4 " + (landing ? "max-w-6xl" : "max-w-4xl")}>
        {links.map(({ label, href, icon: Icon }) => (
          <Link key={href} href={href} prefetch={false} aria-label={label} aria-current={current === href ? "page" : undefined}
            className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-md py-1.5 whitespace-nowrap text-xs font-bold aria-[current=page]:bg-slate-100 aria-[current=page]:underline hover:bg-slate-100 sm:flex-row sm:gap-2 sm:text-sm">
            <Icon size={18} className="text-emerald-700" aria-hidden="true" />
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
