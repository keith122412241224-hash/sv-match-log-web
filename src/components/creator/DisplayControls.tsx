"use client";

import { Copy, ExternalLink, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { scopeList, scopes, type Scope, type Settings, type View } from "@/lib/creator/live-output";
import ui from "./Live.module.css";

export function DisplayControls({ kind, settings, change, obs = false }: {
  kind: View; settings: Settings; change: (next: Settings) => void; obs?: boolean;
}) {
  function toggle(field: Exclude<keyof Settings, "scope">, label: string) {
    return <label className={ui.toggle}>
      <input type="checkbox" checked={settings[field]}
        onChange={event => change({ ...settings, [field]: event.target.checked })} />{label}
    </label>;
  }
  return <div className={ui.controls}>
    <label className={ui.scope}>表示範囲
      <select value={settings.scope}
        onChange={event => change({ ...settings, scope: event.target.value as Scope })}>
        {scopeList(kind).map(value => <option key={value} value={value}>{scopes[value]}</option>)}
      </select>
    </label>
    {kind === "correlation" && toggle("strongOnly", "「かなり有利」のみ")}
    {toggle("showTitle", "タイトル")}
    {toggle("showNames", "デッキ名")}
    {kind === "correlation" && toggle("showStats", "勝率・対戦数")}
    {obs && toggle("transparent", "背景を透過")}
  </div>;
}

export function SourceLink({ href, title }: { href: string; title: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const [url, setUrl] = useState(href);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setUrl(new URL(href, window.location.origin).href);
    setStatus("idle");
  }, [href]);
  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), 2500);
    return () => window.clearTimeout(timer);
  }, [status]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(href, window.location.origin).href);
      setStatus("copied");
    } catch {
      input.current?.focus();
      input.current?.select();
      setStatus("manual");
    }
  }
  return <div className={ui.source}>
    <input ref={input} aria-label={title + "のOBS URL"} readOnly value={url} onFocus={e => e.currentTarget.select()} />
    <button type="button" className={ui.primary} onClick={copy} aria-live="polite">
      {status === "copied" ? <><Check size={16} aria-hidden />コピーしました</> : <><Copy size={16} aria-hidden />URLをコピー</>}
    </button>
    <a className={ui.secondary} href={href} target="_blank" rel="noopener noreferrer">
      <ExternalLink size={16} aria-hidden />OBS表示を開く
    </a>
    {status === "manual" && <p className={ui.note} role="status">URLを選択しました。端末のコピー操作を使ってください。</p>}
  </div>;
}
