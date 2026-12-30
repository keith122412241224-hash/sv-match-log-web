import { SITE_NAME, SITE_TAGLINE } from "@/lib/site-brand";
import { ThemeSelect } from "@/components/ThemeProvider";
import type { Metadata } from "next";
import { groups } from "./topics";
import Link from "next/link";
import { FirstUseTerms, LegalLinks } from "@/components/LegalLinks";
import { GameRightsNotice } from "@/components/GameRightsNotice";
import { ArrowRight, ArrowUp, BarChart3, ChevronDown, FileText, ListPlus, LogIn, Newspaper, PlayCircle } from "lucide-react";
import { signOut } from "@/app/actions";
import { BrandMark } from "@/components/BrandMark";
import { GuideScreenshot } from "@/components/guide/GuideScreenshot";
import { SubmitButton } from "@/components/SubmitButton";
import { getCurrentUser } from "@/lib/data";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sv-match-log-web.vercel.app").replace(/\/$/, "");
const title = `${SITE_NAME}の使い方｜シャドバWBの${SITE_TAGLINE}`;
const description =
  `シャドバWBの戦績管理・環境分析サイト「${SITE_NAME}」の使い方を画像付きで解説します。環境レポートや最新Tier表の見方、ゲスト戦績の取り込み、戦績の入力・編集、対面ごとの勝率の比べ方を紹介します。`;

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: {
    canonical: "/guide"
  },
  openGraph: {
    title,
    description,
    url: `${SITE_URL}/guide`,
    siteName: SITE_NAME,
    locale: "ja_JP",
    type: "article",
    images: [
      {
        url: "/icon/sv-match-log-icon.png",
        width: 512,
        height: 512,
        alt: SITE_NAME
      }
    ]
  },
  twitter: {
    card: "summary",
    title,
    description,
    images: ["/icon/sv-match-log-icon.png"]
  }
};

const groupIcons = [Newspaper, ListPlus, BarChart3];

export default async function GuidePage() {
  const user = await getCurrentUser();
  const signedIn = user?.is_anonymous === false;

  return (
    <main className="min-h-screen bg-surface text-ink">
      <GuideHeader signedIn={signedIn} />

      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-7 sm:py-10">
          <p className="text-sm font-bold text-emerald-700">Shadowverse: Worlds Beyond</p>
          <h1 className="mt-2 text-2xl font-black leading-tight sm:text-4xl">{SITE_NAME}の使い方</h1>
          <p className="mt-3 text-sm leading-6 text-muted sm:text-base">
            最新Tier表・環境データ・環境相性表・環境レポート・
            <Link href="/cards" prefetch={false} className="whitespace-nowrap font-semibold text-emerald-700 underline underline-offset-2">カード検索</Link>
            はログイン不要です。戦績の記録はゲストでも試せます。
          </p>
          <nav id="contents" aria-label="目的別の目次" className="mt-5 grid scroll-mt-4 gap-3 lg:grid-cols-3">
            {groups.map((group, index) => {
              const Icon = groupIcons[index];
              return (
                <div key={group.title} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 sm:px-4 sm:py-3">
                  <h2 className="flex items-center gap-2 border-b border-slate-200 pb-2 font-bold">
                    <Icon size={18} className="text-emerald-700" aria-hidden="true" />
                    {group.title}
                  </h2>
                  <ul className="mt-1 grid grid-cols-2 gap-x-2">
                    {group.topics.map(topic => (
                      <li key={topic.id}>
                        <a href={`#${topic.id}`} className="flex min-h-11 items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline">
                          <ChevronDown size={14} className="shrink-0" aria-hidden="true" />
                          {topic.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </nav>
          {!signedIn && <div className="mt-4"><FirstUseTerms /></div>}
          {signedIn ? <SignedInHeroActions /> : <SignedOutHeroActions />}
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-6">
        <p className="text-sm leading-6 text-muted">
          画像を押すと新しいタブで拡大できます。公開画面は撮影時点の内容です。会員画面の戦績・評価は操作説明用のサンプルです。
        </p>
        {groups.map(group => (
          <section key={group.title} className="mt-8 grid gap-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="border-l-4 border-emerald-700 pl-3 text-xl font-bold sm:text-2xl">{group.title}</h2>
              <a href="#contents" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline">
                <ArrowUp size={16} aria-hidden="true" />目次へ
              </a>
            </div>
            {group.topics.map(topic => {
              const [file, width, height, alt] = topic.image ?? [];
              const src = file && `/guide/${file}.webp`;
              const link = (signedIn && topic.memberLink) || topic.publicLink;
              return (
                <article key={topic.id} id={topic.id} aria-labelledby={`title-${topic.id}`}
                  className={`grid min-w-0 scroll-mt-4 items-start gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5${src ? " lg:grid-cols-2 lg:gap-6" : ""}`}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span className="rounded bg-emerald-50 px-2 py-1 text-emerald-800">{topic.access}</span>
                      <span className="text-muted">{topic.label}</span>
                    </div>
                    <h3 id={`title-${topic.id}`} className="mt-2 text-lg font-bold sm:text-xl">{topic.title}</h3>
                    <div className="mt-3 grid gap-3 text-sm leading-7">
                      {topic.body.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2">
                      {link ? (
                        <Link href={link[0]} prefetch={false} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-emerald-700 underline">
                          {link[1]} <ArrowRight size={16} aria-hidden="true" />
                        </Link>
                      ) : (
                        <Link href="/login" prefetch={false} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-emerald-700 underline">
                          <LogIn size={16} aria-hidden="true" />ログイン
                        </Link>
                      )}
                      <a href="#contents" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:underline">
                        <ArrowUp size={14} aria-hidden="true" />目次へ
                      </a>
                    </div>
                  </div>
                  {src && alt && (
                    <a href={src} target="_blank" rel="noreferrer" aria-label={`${alt}を拡大（新しいタブ）`}
                      className="block min-w-0 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
                      <GuideScreenshot src={src} width={width} height={height} alt={alt} label={topic.label} />
                    </a>
                  )}
                </article>
              );
            })}
          </section>
        ))}

        <section className="mt-8 rounded-md border border-emerald-200 bg-emerald-50 p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                <FileText size={17} aria-hidden="true" />
                {SITE_NAME}
              </div>
              <h2 className="mt-2 text-2xl font-black text-ink">まずは戦績入力から始めてみましょう</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-950">
                {signedIn
                  ? "ログイン中のアカウントで、戦績入力・分析や環境の確認を利用できます。"
                  : "ゲストモードで試してから、無料のアカウント登録で戦績の管理と環境分析を始められます。"}
              </p>
            </div>
            {signedIn ? <SignedInFooterActions /> : <SignedOutFooterActions />}
          </div>
        </section>
      </div>
      <footer className="px-4 py-4">
        <LegalLinks />
        <GameRightsNotice />
      </footer>
    </main>
  );
}

function SignedInHeroActions() {
  return (
    <div className="mt-6 flex flex-wrap gap-3">
      <Link prefetch={false} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-ink px-5 text-sm font-bold text-white hover:bg-slate-700" href="/matches">
        <ListPlus size={17} aria-hidden="true" />
        戦績入力へ
      </Link>
      <Link className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-bold text-ink hover:bg-slate-50" href="/analysis" prefetch={false}>
        <BarChart3 size={17} aria-hidden="true" />
        戦績分析を見る
      </Link>
    </div>
  );
}

function SignedOutHeroActions() {
  return (
    <div className="mt-6 flex flex-wrap gap-3">
      <Link prefetch={false} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-bold text-ink hover:bg-slate-50" href="/guest">
        <PlayCircle size={17} aria-hidden="true" />
        ログインせず試す
      </Link>
      <Link prefetch={false} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-ink px-5 text-sm font-bold text-white hover:bg-slate-700" href="/login">
        <LogIn size={17} aria-hidden="true" />
        無料で始める
      </Link>
    </div>
  );
}

function SignedInFooterActions() {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Link prefetch={false} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-ink px-5 text-sm font-bold text-white hover:bg-slate-700" href="/matches">
        戦績入力へ
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
      <Link className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-emerald-300 bg-white px-5 text-sm font-bold text-ink hover:bg-emerald-50" href="/analysis?scope=mine#personal-matrix" prefetch={false}>
        自分の対面勝率表を見る
      </Link>
    </div>
  );
}

function SignedOutFooterActions() {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Link prefetch={false} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-emerald-300 bg-white px-5 text-sm font-bold text-ink hover:bg-emerald-50" href="/guest">
        ログインせず試す
      </Link>
      <Link prefetch={false} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-ink px-5 text-sm font-bold text-white hover:bg-slate-700" href="/login">
        ログイン／新規登録
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </div>
  );
}

function GuideHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-4">
        <Link prefetch={false} className="flex min-w-0 items-center gap-2 font-bold text-ink" href="/" aria-label={SITE_NAME}>
          <BrandMark className="size-9 shrink-0" />
          <span className="hidden truncate sm:inline">{SITE_NAME}</span>
        </Link>
        <ThemeSelect />
        {signedIn ? (
          <div className="flex flex-wrap items-center gap-1 sm:gap-2">
            <Link prefetch={false} className="hidden rounded-md px-2 py-2 text-sm font-semibold text-muted hover:bg-slate-100 hover:text-ink sm:inline-flex sm:px-3" href="/guide">
              使い方
            </Link>
            <form action={signOut}>
              <SubmitButton className="inline-flex min-h-10 items-center rounded-md px-2 text-sm font-semibold text-muted hover:bg-slate-100 sm:px-3" pendingLabel="ログアウト中..." type="submit" variant="ghost">
                ログアウト
              </SubmitButton>
            </form>
          </div>
        ) : (
          <nav className="flex flex-wrap items-center gap-1 sm:gap-2" aria-label="公開ページ">
            <Link prefetch={false} className="rounded-md px-2 py-2 text-sm font-semibold text-muted hover:bg-slate-100 hover:text-ink sm:px-3" href="/guest">
              ゲストで試す
            </Link>
            <Link prefetch={false} className="hidden rounded-md px-2 py-2 text-sm font-semibold text-muted hover:bg-slate-100 hover:text-ink sm:inline-flex sm:px-3" href="/guide">
              使い方
            </Link>
            <Link prefetch={false} className="inline-flex items-center gap-2 rounded-md bg-ink px-3 py-2 text-sm font-bold text-white hover:bg-slate-700 sm:px-4" href="/login">
              ログイン
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
