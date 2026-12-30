"use client";

import { useState } from "react";
import { ArrowLeft, ChartNoAxesCombined, ChevronDown, Network, Trophy } from "lucide-react";
import { AdminPageLayout } from "@/components/AppHeader";
import { displayUrl, settingsFor, viewNames, type View } from "@/lib/creator/live-output";
import { DisplayControls, SourceLink } from "./DisplayControls";
import ui from "./Live.module.css";

function Source({ kind }: { kind: View }) {
  const [settings, setSettings] = useState(settingsFor(kind));
  const Icon = kind === "tier" ? Trophy : Network;
  const href = displayUrl(kind, settings);
  return <section className={ui.panel} aria-label={viewNames[kind]}>
    <div className={ui.row}>
      <h2><Icon size={20} aria-hidden />{viewNames[kind]}</h2>
      <a className={ui.textLink} href={displayUrl(kind, settings, false)}>プレビューとPNG保存</a>
    </div>
    <details className={ui.options}>
      <summary>表示条件を変更<ChevronDown aria-hidden size={16} /></summary>
      <DisplayControls kind={kind} settings={settings} change={setSettings} obs />
      {href.includes("?") && <button type="button" className={ui.textLink}
        onClick={() => setSettings(settingsFor(kind))}>標準のURLに戻す</button>}
    </details>
    <SourceLink key={href} href={href} title={viewNames[kind]} />
  </section>;
}

export function ObsSources() {
  return <AdminPageLayout className={ui.manager}>
    <a className={ui.back} href="/admin?section=tools"><ArrowLeft size={16} aria-hidden />管理ホームへ戻る</a>
    <h1>OBS表示管理</h1>
    <p className={ui.note}>ブラウザソースに固定URLを登録してください。Tier表と相関図は1920×1080で、再読み込み時に最新の確定版を取得します。配信中は自動で次の版に切り替わりません。環境の切替予定時刻に表示が停止したら、再読み込みしてください。</p>
    <Source kind="tier" />
    <Source kind="correlation" />
    <section className={ui.panel} aria-label="環境データ">
      <h2><ChartNoAxesCombined size={20} aria-hidden />環境データ</h2>
      <p className={ui.note}>現在の環境の実戦集計を表示します。期間やランクは<a href="/admin?section=tools" className={ui.textLink}>管理ホームの環境データ</a>で指定できます。</p>
      <SourceLink href="/admin/obs/environment" title="環境データ" />
    </section>
    <p className={ui.note}>OBSでも管理者ログインが必要です。保存済み作品の旧URLからは、初回のみ新しいURLへ切り替えてください。表示条件を変えたときもURLの差し替えが必要です。</p>
  </AdminPageLayout>;
}
