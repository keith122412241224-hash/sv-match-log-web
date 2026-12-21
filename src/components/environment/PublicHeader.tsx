import { SITE_NAME } from "@/lib/site-brand";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/data";
import Link from "next/link";
import { NotebookPen, Sun } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { ThemeSelect } from "@/components/ThemeProvider";
import { PublicEnvironmentNav } from "./PublicEnvironmentNav";

const action = "inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-md px-1 text-xs font-bold hover:bg-slate-100 sm:px-3 sm:text-sm";

export function PublicHeader({ landing = false, member, current }: {
  landing?: boolean;
  member?: boolean;
  current?: string;
}) {
  const home = current === "/" && member === false;
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-1 px-2 py-2 sm:px-4 sm:py-3">
        <Link prefetch={false} href="/" aria-label={SITE_NAME} className="flex min-h-11 min-w-11 items-center justify-center gap-2 font-bold">
          <BrandMark className="size-8 sm:size-9" />
          <span className={home ? "whitespace-nowrap text-sm tracking-tight min-[380px]:text-base sm:text-lg" : "hidden md:inline"}>{SITE_NAME}</span>
        </Link>
        <div className="flex items-center gap-1 sm:gap-2">
          {home ? (
            <div className="relative grid size-11 place-items-center rounded-md text-muted focus-within:ring-2 focus-within:ring-blue-600 sm:contents">
              <Sun className="sm:hidden" size={18} aria-hidden="true" />
              <div className="absolute inset-0 overflow-hidden opacity-0 sm:static sm:opacity-100">
                <ThemeSelect />
              </div>
            </div>
          ) : <ThemeSelect />}
          <Link className="hidden min-h-11 items-center px-3 text-sm font-bold sm:inline-flex" prefetch={false} href="/guide">使い方</Link>
          {home ? (
            <>
              <Link className={action} prefetch={false} href="/login">ログイン</Link>
              <Link className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-emerald-700 px-2 text-xs font-bold text-white [[data-theme=dark]_&]:bg-[#81e4c2] [[data-theme=dark]_&]:text-slate-800 sm:px-4 sm:text-sm"
                prefetch={false} href="/guest?tab=input">
                <NotebookPen size={16} aria-hidden="true" className="hidden min-[380px]:block" />戦績入力
              </Link>
            </>
          ) : member === undefined ? (
            <Suspense fallback={<div aria-hidden="true" className="w-40" />}>
              <ViewerActions />
            </Suspense>
          ) : <AccountActions member={member} />}
        </div>
      </div>
      <PublicEnvironmentNav landing={landing} current={current} />
    </header>
  );
}

async function ViewerActions() {
  const user = await getCurrentUser().catch(() => null);
  return <AccountActions member={user?.is_anonymous === false} />;
}

function AccountActions({ member }: { member: boolean }) {
  return member ? (
    <Link className={action} prefetch={false} href="/">会員ホームに戻る</Link>
  ) : (
    <>
      <Link className={action} prefetch={false} aria-label="ゲストで試す" href="/guest">ゲスト<span className="hidden sm:inline">で試す</span></Link>
      <Link className={action} prefetch={false} href="/login">ログイン</Link>
      <Link className="inline-flex min-h-11 items-center whitespace-nowrap rounded-md bg-ink px-2 text-xs font-bold text-white sm:px-4 sm:text-sm" prefetch={false} href="/login?mode=signup">新規登録</Link>
    </>
  );
}
