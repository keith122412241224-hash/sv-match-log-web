"use client";

import { SITE_NAME } from "@/lib/site-brand";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ThemeSelect } from "@/components/ThemeProvider";
import Link from "next/link";
import { BarChart3, Grid3X3, Home, ListPlus, LockKeyhole, LogOut, Newspaper, Swords } from "lucide-react";
import { signOut } from "@/app/actions";
import { BrandMark } from "@/components/BrandMark";
import { SubmitButton } from "@/components/SubmitButton";
import { memberReportsPath } from "@/lib/member-reports";

const navItems = [
  { href: "/", label: "ホーム", icon: Home },
  { href: "/matches", label: "戦績入力", icon: ListPlus },
  { href: "/decks", label: "デッキ管理", short: "デッキ", icon: Swords },
  { href: "/analysis", label: "戦績分析", icon: BarChart3 },
  { href: "/environment", label: "環境分析", icon: BarChart3 },
  { href: "/matrix", label: "対面勝率表", icon: Grid3X3 },
  { href: memberReportsPath, label: "レポート", icon: Newspaper },
  { href: "/admin", label: "管理", icon: LockKeyhole }
];

type HeaderProps = {
  showAdmin: boolean;
  showEnvironment: boolean;
  navigationPrefetch?: boolean;
  activeHref?: string;
  canLeave?: () => boolean;
};

export function AdminPageLayout({ children, className, canLeave }: {
  children: ReactNode;
  className: string;
  canLeave?: () => boolean;
}) {
  return <>
    <AppHeader showAdmin showEnvironment activeHref="/admin" navigationPrefetch={false} canLeave={canLeave} />
    <main className={className}>{children}</main>
  </>;
}

export function AppHeader({ showAdmin, showEnvironment, navigationPrefetch = true, activeHref, canLeave }: HeaderProps) {
  const pathname = usePathname();
  const current = activeHref ?? pathname;
  const visibleNavItems = navItems.filter((item) => (item.href !== "/admin" || showAdmin)
    && (showEnvironment || (item.href !== "/environment" && item.href !== memberReportsPath)));
  const guardNavigation = canLeave && ((event: { preventDefault(): void }) => {
    if (!canLeave()) event.preventDefault();
  });

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-4 sm:py-3">
        <Link onNavigate={guardNavigation} href="/" aria-label={SITE_NAME} className="flex min-w-0 items-center gap-2 font-bold text-ink">
          <BrandMark className="size-8 sm:size-9" />
          <span className="hidden sm:inline">{SITE_NAME}</span>
          <span className="sm:hidden">SVML</span>
        </Link>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <ThemeSelect />
          <Link className="rounded-md px-2 py-2 text-sm font-semibold text-muted hover:bg-slate-100 hover:text-ink sm:px-3" href="/guide" onNavigate={guardNavigation}>
            使い方
          </Link>
          <form action={signOut} onSubmit={guardNavigation}>
            <SubmitButton aria-label="ログアウト" className="inline-flex min-h-10 items-center gap-2 rounded-md px-2 text-sm font-semibold text-muted hover:bg-slate-100 sm:px-3" pendingLabel="ログアウト中..." type="submit" variant="ghost">
              <LogOut size={17} aria-hidden="true" />
              <span className="hidden sm:inline">ログアウト</span>
            </SubmitButton>
          </form>
        </div>
      </div>
      <nav
        aria-label="グローバルナビゲーション"
        className="mx-auto grid max-w-7xl grid-cols-4 gap-1 px-1 pb-2 sm:flex sm:justify-between sm:px-4 sm:pb-3 lg:justify-start"
      >
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          // Avoid preloading report lists, full-match aggregates and admin data on every page.
          const prefetch = navigationPrefetch && !["/", "/analysis", "/matrix", "/environment", memberReportsPath, "/admin"].includes(item.href);
          return (
            <Link
              className="inline-flex min-h-11 min-w-0 sm:flex-col items-center justify-center gap-1 whitespace-nowrap rounded-md py-2 text-xs font-semibold leading-none text-muted hover:bg-slate-100 hover:text-ink aria-[current=page]:bg-slate-100 aria-[current=page]:text-ink aria-[current=page]:underline min-[800px]:text-sm lg:shrink-0 lg:flex-row lg:gap-2 lg:px-3"
              aria-label={item.label}
              aria-current={item.href === current ? "page" : undefined}
              href={item.href}
              onNavigate={guardNavigation}
              key={item.href}
              prefetch={prefetch}
            >
              <Icon className="hidden shrink-0 sm:block" size={17} aria-hidden="true" />
              {item.short ? <>
                <span className="min-[480px]:hidden">{item.short}</span>
                <span className="hidden min-[480px]:inline">{item.label}</span>
              </> : <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
