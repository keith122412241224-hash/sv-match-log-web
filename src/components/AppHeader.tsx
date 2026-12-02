import type { ReactNode } from "react";
import { ThemeSelect } from "@/components/ThemeProvider";
import Link from "next/link";
import { BarChart3, Grid3X3, Home, ListPlus, LockKeyhole, LogOut, Swords } from "lucide-react";
import { signOut } from "@/app/actions";
import { BrandMark } from "@/components/BrandMark";
import { SubmitButton } from "@/components/SubmitButton";

const navItems = [
  { href: "/", label: "ホーム", icon: Home },
  { href: "/matches", label: "戦績入力", icon: ListPlus },
  { href: "/decks", label: "デッキ管理", icon: Swords },
  { href: "/analysis", label: "分析", icon: BarChart3 },
  { href: "/environment", label: "環境", icon: BarChart3 },
  { href: "/matrix", label: "相性表", icon: Grid3X3 },
  { href: "/admin", label: "管理", icon: LockKeyhole }
];

type HeaderProps = {
  showAdmin: boolean;
  showEnvironment: boolean;
  navigationPrefetch?: boolean;
  adminSection?: boolean;
  canLeave?: () => boolean;
};

export function AdminPageLayout({ children, className, canLeave }: {
  children: ReactNode;
  className: string;
  canLeave?: () => boolean;
}) {
  return <>
    <AppHeader showAdmin showEnvironment adminSection navigationPrefetch={false} canLeave={canLeave} />
    <main className={className}>{children}</main>
  </>;
}

export function AppHeader({ showAdmin, showEnvironment, navigationPrefetch = true, adminSection, canLeave }: HeaderProps) {
  const visibleNavItems = navItems.filter((item) => (item.href !== "/admin" || showAdmin)
    && (item.href !== "/environment" || showEnvironment));
  const guardNavigation = canLeave && ((event: { preventDefault(): void }) => {
    if (!canLeave()) event.preventDefault();
  });

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-4 sm:py-3">
        <Link onNavigate={guardNavigation} href="/" className="flex min-w-0 items-center gap-2 font-bold text-ink">
          <BrandMark className="size-8 sm:size-9" />
          <span className="hidden sm:inline">SV Match Log Web</span>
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
        className="mx-auto grid max-w-7xl gap-1 px-2 pb-2 sm:flex sm:overflow-x-auto sm:px-4 sm:pb-3"
        style={{ gridTemplateColumns: `repeat(${visibleNavItems.length}, minmax(0, 1fr))` }}
      >
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          // Fetch full-match aggregates and unpaginated admin lists only on navigation.
          const prefetch = navigationPrefetch && !["/analysis", "/matrix", "/environment", "/admin"].includes(item.href);
          return (
            <Link
              className="inline-flex min-w-0 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-[11px] font-semibold leading-none text-muted hover:bg-slate-100 hover:text-ink aria-[current=page]:bg-slate-100 aria-[current=page]:text-ink aria-[current=page]:underline sm:min-h-10 sm:shrink-0 sm:flex-row sm:gap-2 sm:px-3 sm:text-sm"
              aria-current={adminSection && item.href === "/admin" ? "page" : undefined}
              href={item.href}
              onNavigate={guardNavigation}
              key={item.href}
              prefetch={prefetch}
            >
              <Icon className="shrink-0" size={17} aria-hidden="true" />
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
