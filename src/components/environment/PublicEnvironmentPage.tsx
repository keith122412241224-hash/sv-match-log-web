import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/BrandMark";
import { LegalLinks } from "@/components/LegalLinks";
import { PublicEnvironmentNav } from "./PublicEnvironmentNav";
import { ThemeSelect } from "@/components/ThemeProvider";

export function PublicEnvironmentPage({ title, description, related, reportsIndex, children }: {
  title: string; description: string; related: "/matchups" | "/meta"; reportsIndex?: boolean; children: ReactNode
}) {
  return <div className="min-h-screen bg-surface text-ink">
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-bold"><BrandMark className="size-9" />SV Match Log</Link>
        <ThemeSelect />
      </div>
      <PublicEnvironmentNav />
    </header>
    <main className="mx-auto grid max-w-4xl gap-6 px-4 py-8 sm:py-12">
      <div className="min-w-0 break-words"><h1 className="text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-3 text-sm leading-7 text-muted">{description}</p>
      </div>
      {children}
      <nav aria-label="関連ページ" className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-slate-200 pt-4 text-sm font-bold">
        <Link className="underline" prefetch={false} href={related}>{related === "/matchups" ? "最新環境相性表を見る" : "最新環境データを見る"}</Link>
        {!reportsIndex && <Link className="underline" prefetch={false} href="/reports">環境レポート一覧</Link>}
        <Link className="underline" href="/">トップページ</Link>
        <Link className="rounded-md bg-ink px-4 py-3 text-white" href="/login?mode=signup">無料で戦績管理を始める</Link>
        {related === "/meta" && <Link className="underline" href="/login">ログイン</Link>}
      </nav>
    </main>
    <footer className="mx-auto max-w-4xl px-4 pb-6"><LegalLinks /></footer>
  </div>;
}
