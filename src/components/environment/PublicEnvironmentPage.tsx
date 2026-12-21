import Link from "next/link";
import type { ReactNode } from "react";
import { LegalLinks } from "@/components/LegalLinks";
import { GameRightsNotice } from "@/components/GameRightsNotice";
import { PublicHeader } from "./PublicHeader";

export function PublicEnvironmentPage({ title, description, related, current = "/reports", reportsIndex, children }: {
  current?: "/matchups" | "/meta" | "/reports" | "/cards" | "/deck-guides";
  title: ReactNode; description: ReactNode; related: "/matchups" | "/meta"; reportsIndex?: boolean; children: ReactNode
}) {
  return <div className="min-h-screen bg-surface text-ink">
    <PublicHeader current={current} />
    <main className="mx-auto grid max-w-4xl gap-6 px-4 py-8 sm:py-12">
      <div className="min-w-0 break-words"><h1 className="text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-3 text-sm leading-7 text-muted">{description}</p>
      </div>
      {children}
      <nav aria-label="関連ページ" className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-slate-200 pt-4 text-sm font-bold">
        <Link className="underline" prefetch={false} href={related}>{related === "/matchups" ? "最新環境相性表を見る" : "最新環境データを見る"}</Link>
        {!reportsIndex && <Link className="underline" prefetch={false} href="/reports">環境レポート一覧</Link>}
        <Link className="underline" prefetch={false} href="/guide">使い方</Link>
        <Link className="underline" prefetch={false} href="/">トップページ</Link>
      </nav>
    </main>
    <footer className="mx-auto max-w-4xl px-4 pb-6">
      <LegalLinks />
      <GameRightsNotice />
    </footer>
  </div>;
}
