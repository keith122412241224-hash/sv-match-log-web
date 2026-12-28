"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, MonitorPlay, Network, RotateCw, Trophy } from "lucide-react";
import { AdminPageLayout } from "@/components/AppHeader";
import { formatJstDateTime } from "@/lib/utils";
import { buildDisplay, displayUrl, settingsFor, viewNames, type Edition, type Settings, type View } from "@/lib/creator/live-output";
import { ArtworkFrame } from "./ArtworkFrame";
import { ArtworkPngButton } from "./ArtworkPngButton";
import { DisplayControls, SourceLink } from "./DisplayControls";
import ui from "./Live.module.css";

export function LiveStudio({ edition, initialView, initialSettings }: {
  edition: Edition; initialView: View; initialSettings: Settings;
}) {
  const [kind, setKind] = useState(initialView);
  const [values, setValues] = useState({
    tier: settingsFor("tier"), correlation: settingsFor("correlation"), [initialView]: initialSettings
  });
  const [zoom, setZoom] = useState("fit");
  const preview = useRef<HTMLDivElement>(null);
  const settings = values[kind];
  const { source } = edition;
  const { output, message, selected } = useMemo(() => buildDisplay(edition, kind, settings), [edition, kind, settings]);
  const visible = output?.images.length ?? 0;
  const graph = kind === "correlation";
  const href = displayUrl(kind, settings);
  function update(view: View, next: Settings) {
    setKind(view);
    setValues(current => ({ ...current, [view]: next }));
    window.history.replaceState(null, "", displayUrl(view, next, false));
  }
  return <AdminPageLayout className={ui.studio}>
    <div className={ui.row}>
      <a className={ui.back} href="/admin?section=tools"><ArrowLeft size={16} aria-hidden />管理ホームへ戻る</a>
      <a className={ui.back} href="/admin/creator/obs-sets"><MonitorPlay size={17} aria-hidden />OBS表示管理</a>
    </div>
    <div className={ui.row}>
      <div className={ui.identity}>
        <h1>Tier表・相関図</h1>
        {source && <p className={ui.note}>{source.environmentName}　確定版 {formatJstDateTime(source.asOf)} JST</p>}
      </div>
      <div className={ui.actions}>
        <button className={ui.secondary} type="button" onClick={() => window.location.reload()}>
          <RotateCw size={15} aria-hidden />最新を取得
        </button>
        <div className={ui.export}><ArtworkPngButton preview={preview} kind={kind} busy={!output} /></div>
      </div>
    </div>
    <section className={ui.board} aria-label="総合環境評価の出力">
      <div className={ui.bar}>
        <div className={ui.tabs} role="group" aria-label="出力の種類">
          {(["tier","correlation"] as const).map(view => {
            const Icon = view === "tier" ? Trophy : Network;
            return <button key={view} type="button" aria-pressed={view === kind} onClick={() => update(view, values[view])}>
              <Icon size={17} aria-hidden />{viewNames[view]}
            </button>;
          })}
        </div>
        <DisplayControls settings={settings} kind={kind} change={next => update(kind, next)} />
      </div>
      {output ? <div key={kind + zoom} className={ui.scroll} ref={preview} data-zoom={zoom}
        aria-label={viewNames[kind] + "のプレビュー"} role="region" tabIndex={0}>
        <div style={{ width: zoom === "actual" ? "1920px" : zoom === "double" ? "200%" : "100%" }}>
          <ArtworkFrame output={output} transparent={false} />
        </div>
      </div> : <div className={ui.empty} role="status">
        <strong>{message}</strong>
        {source ? <button className={ui.secondary} type="button"
          onClick={() => update(kind, { ...settings, scope: "all", strongOnly: false })}>全デッキで表示</button>
          : <a className={ui.textLink} href="/admin/environment-review">総合環境評価を開く</a>}
      </div>}
      <div className={ui.footer}>
        <div aria-live="polite" className={ui.note}>
          {output && <strong>{visible}デッキ表示{graph && " ・ 矢印" + output.graph.edges.length + "本"}</strong>}
          {graph && selected > visible && <span>　矢印がない{selected - visible}デッキは非表示</span>}
          {output && <span>　PNG 1920×1080</span>}
        </div>
        <label className={ui.scope}>表示倍率
          <select value={zoom} disabled={!output} onChange={event => setZoom(event.target.value)}>
            <option value="fit">幅に合わせる</option><option value="double">2倍</option><option value="actual">原寸</option>
          </select>
        </label>
      </div>
    </section>
    {output && output.graph.edges.length > 40 && <p className={ui.note}>矢印が多いときは、表示範囲を絞るか「かなり有利」のみを選ぶと見やすくなります。</p>}
    <details className={ui.options}>
      <summary><MonitorPlay size={17} aria-hidden />この条件でOBSに表示<ChevronDown size={16} aria-hidden /></summary>
      <label className={ui.toggle}><input type="checkbox" checked={settings.transparent}
        onChange={e => update(kind, { ...settings, transparent: e.target.checked })} />OBSの背景を透過</label>
      <SourceLink key={href} href={href} title={viewNames[kind]} />
      <p className={ui.note}>OBSは再読み込み時に最新の確定版を表示します。PNGの背景は濃紺です。</p>
    </details>
  </AdminPageLayout>;
}
