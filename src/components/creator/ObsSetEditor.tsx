"use client";

import { ArrowDown, ArrowUp, Copy, ExternalLink, Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AdminPageLayout } from "@/components/AppHeader";
import { RankMultiSelect } from "@/components/RankMultiSelect";
import { OBS_CONTENTS, OBS_LABELS, obsOptions, selectedObsContents, obsCompositionUrl, parseObsSet, type ObsSet, type ObsContent } from "@/lib/creator/obs-set";
import { creatorRead, type CreatorPage, type TierSummary } from "@/lib/creator/pagination";
import type { CorrelationSummary, getObsSet } from "@/lib/creator/independent-server";
import { DASHBOARD_PERIODS, dashboardPeriodLabel, normalizeDashboardPeriod } from "@/lib/environment-dashboard-period";
import { selectInitialEnvironmentId } from "@/lib/environment-selection";
import { getRankSelectionLabel } from "@/lib/rank-selection";
import { cn, formatJstDateTime } from "@/lib/utils";
import type { Environment } from "@/types/database";
import { CreatorPager, useCreatorPage } from "./CreatorPager";
import { useUnsavedChanges } from "./useUnsavedChanges";
import styles from "./Creator.module.css";

type Selection = Awaited<ReturnType<typeof getObsSet>>;
type Area = "editor" | "output" | "library";
const modes = { continuous: "縦連続表示", individual: "個別表示" } as const;
const inputSize = { width: 18, height: 18, minHeight: 18, padding: 0, flexShrink: 0 };

function choice(selected: boolean) {
  return cn(styles.check, "min-h-11 cursor-pointer rounded-md border px-3 py-2 font-semibold",
    selected ? "border-emerald-700 bg-emerald-50 text-emerald-900" : "border-slate-200 hover:bg-slate-50");
}

function WorkSelector({ label, items, value, title, disabled, onSelect, children }: {
  label: string; items: { id: string; title: string }[]; value: string; title: string;
  disabled: boolean; onSelect: (id: string, name: string) => void; children: ReactNode;
}) {
  const fallback = "無題の" + label;
  return <div className="grid content-start gap-2">
    <label className="font-semibold">表示する{label}
      <select aria-label={"表示する" + label} className="bg-white font-normal" value={value} disabled={disabled}
        onChange={event => onSelect(event.target.value, items.find(w => w.id === event.target.value)?.title ?? "")}>
        <option value="">{items.length ? "選択してください" : "このページに作品はありません"}</option>
        {value && !items.some(w => w.id === value) && <option value={value}>{title || fallback}（選択中）</option>}
        {items.map(work => <option value={work.id} key={work.id}>{work.title || fallback}</option>)}
      </select>
    </label>
    {children}
  </div>;
}

export function ObsSetEditor({ initial, environments }: { environments: Environment[]; initial: { sets: CreatorPage<ObsSet>; tiers: CreatorPage<TierSummary>; correlations: CreatorPage<CorrelationSummary>; selection: Selection | null } }) {
  const sets = useCreatorPage<ObsSet, CreatorPage<ObsSet>>("obs-sets", initial.sets);
  const tiers = useCreatorPage<TierSummary, CreatorPage<TierSummary>>("works", initial.tiers);
  const correlations = useCreatorPage<CorrelationSummary, CreatorPage<CorrelationSummary>>("correlations", initial.correlations);
  const [current, setCurrent] = useState(initial.selection?.set ?? null);
  const [name, setName] = useState(current?.name ?? "新しいOBSセット");
  const [tierId, setTierId] = useState(current?.tier_work_id ?? ""), [correlationId, setCorrelationId] = useState(current?.correlation_id ?? "");
  const [tierName, setTierName] = useState(initial.selection?.tier?.work.document.title ?? ""), [correlationName, setCorrelationName] = useState(initial.selection?.correlation?.correlation.document.title ?? "");
  const [options, setOptions] = useState(obsOptions(current));
  const [enabled, setEnabled] = useState<ObsContent[]>(current ? selectedObsContents(current) : ["tier", "correlation"]);
  const initialEnvironment = () => selectInitialEnvironmentId(environments);
  const [environmentId, setEnvironmentId] = useState(current?.environment_id ?? initialEnvironment());
  const [urlView, setUrlView] = useState<ObsContent | "">(current?.display_mode === "individual" ? selectedObsContents(current)[0] : "");
  const [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false), [transparent, setTransparent] = useState(false);
  const [notice, setNotice] = useState<{ area: Area; error: boolean; text: string } | null>(null);
  const active = useRef(false), confirmLeave = useUnsavedChanges(dirty);
  const editor = useRef<HTMLHeadingElement>(null), urlInput = useRef<HTMLInputElement>(null);
  const [origin, setOrigin] = useState("");
  useEffect(() => { setOrigin(window.location.origin); }, []);

  const savedContents = current ? selectedObsContents(current) : [];
  const url = current ? obsCompositionUrl(current.id, transparent, urlView && savedContents.includes(urlView) ? urlView : undefined) : "";
  const visibleOrder = options.content_order.filter(k => enabled.includes(k));
  const environment = environments.find(item => item.id === environmentId);
  const descriptions = {
    environment: environment ? [environment.name, dashboardPeriodLabel(options.environment_period), getRankSelectionLabel(options.environment_ranks)].join("・") : "",
    tier: tierId && (tierName || "無題のTier表"),
    correlation: correlationId && (correlationName || "無題の相関図")
  };
  const missing = visibleOrder.filter(content => !descriptions[content]);
  const problem = !name.trim() ? "セット名を入力してください。"
    : !enabled.length ? "表示するコンテンツを1つ以上選択してください。"
    : missing.length ? missing.map(content => OBS_LABELS[content]).join("・") + "を選択してください。" : "";

  function changed() {
    setDirty(true);
    setNotice(null);
  }
  function feedback(area: Area) {
    return notice?.area === area && <p role={notice.error ? "alert" : "status"}
      className={cn(styles.notice, notice.error && styles.error, "text-sm")}>{notice.text}</p>;
  }
  async function run(area: Area, task: () => Promise<void>) {
    if (active.current) return;
    active.current = true; setBusy(true); setNotice(null);
    try { await task(); }
    catch (e) { setNotice({ area, error: true, text: e instanceof Error ? e.message : "処理に失敗しました。" }); }
    finally { active.current = false; setBusy(false); }
  }
  async function post(body: Record<string, unknown>) {
    const r = await fetch("/admin/creator/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await r.json();
    if (!r.ok) throw Error(result.error);
    return result;
  }
  function select(data: Selection | null) {
    const s = data?.set ?? null;
    setCurrent(s); setName(s?.name ?? "新しいOBSセット"); setTierId(s?.tier_work_id ?? ""); setCorrelationId(s?.correlation_id ?? "");
    setTierName(data?.tier?.work.document.title ?? ""); setCorrelationName(data?.correlation?.correlation.document.title ?? "");
    setOptions(obsOptions(s)); setEnabled(s ? selectedObsContents(s) : ["tier", "correlation"]);
    setEnvironmentId(s?.environment_id ?? initialEnvironment()); setUrlView(s?.display_mode === "individual" ? selectedObsContents(s)[0] : ""); setDirty(false);
    window.history.replaceState(null, "", "/admin/creator/obs-sets" + (s ? "?set=" + s.id : ""));
  }
  function focusEditor() {
    editor.current?.focus({ preventScroll: true });
    editor.current?.scrollIntoView({ block: "start" });
  }
  function move(content: ObsContent, delta: number) {
    const order = [...options.content_order], other = visibleOrder[visibleOrder.indexOf(content) + delta];
    if (!other) return;
    const a = order.indexOf(content), b = order.indexOf(other);
    [order[a], order[b]] = [order[b], order[a]];
    setOptions({ ...options, content_order: order }); changed();
  }
  // A failed list refresh must not turn an acknowledged save or deletion into a failed write.
  async function refreshAfterWrite(area: Area, index: number, message: string) {
    try {
      await sets.load(index);
      setNotice({ area, error: false, text: message });
    } catch {
      setNotice({ area, error: true, text: message + "一覧の更新に失敗しました。保存済みOBSセットから再試行してください。" });
    }
  }
  async function save() {
    const values = parseObsSet({ name, ...options, environment_id: enabled.includes("environment") ? environmentId : null,
      tier_work_id: enabled.includes("tier") ? tierId : null, correlation_id: enabled.includes("correlation") ? correlationId : null });
    const { set }: { set: ObsSet } = await post({ action: "save-obs-set", id: current?.id, revision: current?.revision, values });
    setCurrent(set); setName(set.name); setUrlView(set.display_mode === "individual" ? selectedObsContents(set)[0] : "");
    setDirty(false);
    window.history.replaceState(null, "", "?set=" + set.id);
    await refreshAfterWrite("editor", 0, "OBSセットを保存しました。");
  }
  function remove(set: ObsSet) {
    const editing = current?.id === set.id;
    const warning = editing && dirty ? "編集中の変更も破棄されます。\n" : "";
    if (!window.confirm("「" + set.name + "」を削除しますか？\n" + warning + "このセットのOBS URLは使えなくなります。環境・Tier表・相関図は残ります。")) return;
    void run("library", async () => {
      await post({ action: "delete-obs-set", id: set.id, revision: set.revision });
      if (editing) select(null);
      sets.setPage(page => ({ ...page, items: page.items.filter(item => item.id !== set.id) }));
      const page = sets.page.items.length === 1 ? Math.max(0, sets.index - 1) : sets.index;
      await refreshAfterWrite("library", page, "「" + set.name + "」を削除しました。");
    });
  }
  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(new URL(url, window.location.origin).href);
      setNotice({ area: "output", error: false, text: "OBS URLをコピーしました。" });
    } catch {
      urlInput.current?.select();
      throw Error("自動コピーできませんでした。OBS URL欄からコピーしてください。");
    }
  }
  const pager = (label: string, list: typeof tiers | typeof correlations | typeof sets) => {
    const load = (index: number) => void run(list === sets ? "library" : "editor", () => list.load(index));
    return <CreatorPager label={label} index={list.index} hasNext={!!list.page.nextCursor} busy={busy}
      loading={list.loading} error={list.error} onPage={load} onRetry={() => load(list.retryTarget)} />;
  };

  return <AdminPageLayout className={styles.page} canLeave={() => !busy && !active.current && confirmLeave()}>
    <header className={styles.header}>
      <h1>OBS表示管理</h1>
      <div className={styles.toolbar}>
        <button className="inline-flex items-center gap-1.5" disabled={busy} onClick={() => {
          if (confirmLeave()) { select(null); setNotice(null); focusEditor(); }
        }}><Plus size={16} aria-hidden="true" />新しいセット</button>
        <a className={cn(styles.button, "inline-flex items-center")} href="#saved-obs">保存済みから選ぶ</a>
        <Link className={cn(styles.button, "inline-flex items-center")} href="/admin?section=tools" aria-disabled={busy}
          onClick={e => { if (busy || active.current || !confirmLeave()) e.preventDefault(); }}>管理ホームへ戻る</Link>
      </div>
    </header>

    <section aria-label="セット編集" className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(21rem,1fr)]">
      <div className={styles.panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 ref={editor} tabIndex={-1} className="scroll-mt-44">セット内容</h2>
          <span className={cn("rounded-md px-2 py-1 text-xs font-bold", dirty ? "bg-amber-50 text-amber-900" : current ? "bg-emerald-50 text-emerald-900" : "bg-slate-100 text-muted")}>
            {dirty ? "未保存の変更あり" : current ? "保存済み" : "新規セット（未保存）"}
          </span>
        </div>
        <label className="font-semibold">セット名
          <input value={name} maxLength={120} required disabled={busy} className="bg-white font-normal"
            onChange={e => { setName(e.target.value); changed(); }} />
        </label>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">表示するコンテンツ</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {OBS_CONTENTS.map(content => <label key={content} className={choice(enabled.includes(content))}>
              <input type="checkbox" className="accent-emerald-700" style={inputSize} checked={enabled.includes(content)} disabled={busy}
                onChange={e => { setEnabled(e.target.checked ? [...enabled, content] : enabled.filter(k => k !== content)); changed(); }} />
              {OBS_LABELS[content]}
            </label>)}
          </div>
        </fieldset>

        {enabled.includes("environment") && <fieldset className="rounded-md border border-slate-200 bg-slate-50 p-3">
          <legend className="px-1 text-sm font-bold">環境データの集計条件</legend>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
            <label>環境
              <select aria-label="環境" className="bg-white" value={environmentId} disabled={busy || !environments.length}
                onChange={e => { setEnvironmentId(e.target.value); changed(); }}>
                {!environment && <option value="">{environments.length ? "環境を選択してください" : "選択できる環境がありません"}</option>}
                {environments.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </label>
            <label>期間
              <select aria-label="期間" className="bg-white" disabled={busy} value={options.environment_period}
                onChange={e => { setOptions({ ...options, environment_period: normalizeDashboardPeriod(e.target.value) }); changed(); }}>
                {DASHBOARD_PERIODS.map(p => <option key={p.value} value={p.value}>{dashboardPeriodLabel(p.value)}</option>)}
              </select>
            </label>
            <div className="sm:col-span-2">
              <RankMultiSelect label="ランク・レート帯" disabled={busy} value={options.environment_ranks}
                onApply={ranks => { setOptions({ ...options, environment_ranks: ranks }); changed(); }} />
            </div>
          </div>
        </fieldset>}

        <div className={cn("grid gap-4", enabled.includes("tier") && enabled.includes("correlation") && "sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2")}>
          {enabled.includes("tier") && <WorkSelector label="Tier表" items={tiers.page.items} value={tierId} title={tierName} disabled={busy}
            onSelect={(id, title) => { setTierId(id); setTierName(title); changed(); }}>{pager("Tier表", tiers)}</WorkSelector>}
          {enabled.includes("correlation") && <WorkSelector label="相関図" items={correlations.page.items} value={correlationId} title={correlationName} disabled={busy}
            onSelect={(id, title) => { setCorrelationId(id); setCorrelationName(title); changed(); }}>{pager("相関図", correlations)}</WorkSelector>}
        </div>
      </div>

      <div className="grid gap-4">
        <div className={styles.panel}>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">表示方法</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["continuous", "individual"] as const).map(value => <label className={choice(options.display_mode === value)} key={value}>
                <input type="radio" name="display-mode" className="accent-emerald-700" style={inputSize}
                  checked={options.display_mode === value} disabled={busy} onChange={() => { setOptions({ ...options, display_mode: value }); changed(); }} />
                {modes[value]}
              </label>)}
            </div>
          </fieldset>
          <p className={styles.muted}>{options.display_mode === "continuous"
            ? "上から順に、幅1920pxを基準に並べて表示します。"
            : "先頭のコンテンツを表示します。保存後に個別のURLも選べます。"}</p>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">表示順序</legend>
            <ol className="grid gap-2">
              {visibleOrder.map((content, index) => <li key={content} data-order-content={content}
                className="flex items-center gap-2 rounded-md bg-slate-50 p-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-slate-200 text-xs font-bold">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{OBS_LABELS[content]}</p>
                  <p className={cn("break-words text-xs", descriptions[content] ? "text-muted" : "text-amber-900")}>{descriptions[content] || "未選択"}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button className="grid w-11 place-items-center" aria-label={OBS_LABELS[content] + "を上へ"}
                    disabled={busy || index === 0} onClick={() => move(content, -1)}><ArrowUp size={17} aria-hidden="true" /></button>
                  <button className="grid w-11 place-items-center" aria-label={OBS_LABELS[content] + "を下へ"}
                    disabled={busy || index === visibleOrder.length - 1} onClick={() => move(content, 1)}><ArrowDown size={17} aria-hidden="true" /></button>
                </div>
              </li>)}
            </ol>
          </fieldset>
          {problem && <p id="obs-save-problem" className="text-sm text-amber-900">{problem}</p>}
          <button className={cn(styles.primary, "inline-flex items-center justify-center gap-2 font-semibold")}
            disabled={busy || !!problem} aria-describedby={problem ? "obs-save-problem" : undefined} onClick={() => void run("editor", save)}>
            <Save size={17} aria-hidden="true" />{busy ? "処理中…" : "セットを保存"}
          </button>
          {feedback("editor")}
        </div>

        <div className={styles.panel}>
          <h2>OBS表示</h2>
          {current ? <>
            {dirty && <p className="break-words rounded-md bg-amber-50 p-3 text-sm text-amber-900">
              OBSには最後に保存したセットが表示されます。「{current.name}」に変更を反映するには、セットを保存してください。
            </p>}
            <label>OBSの表示対象
              <select aria-label="OBSの表示対象" className="bg-white" value={urlView} disabled={busy}
                onChange={e => { setUrlView(e.target.value as ObsContent | ""); setNotice(null); }}>
                <option value="">保存した表示方法</option>
                {savedContents.map(content => <option key={content} value={content}>{OBS_LABELS[content]}のみ</option>)}
              </select>
            </label>
            <label className={cn(styles.check, "min-h-11 cursor-pointer")}>
              <input type="checkbox" style={inputSize} className="accent-emerald-700" checked={transparent} disabled={busy}
                onChange={e => { setTransparent(e.target.checked); setNotice(null); }} />OBSの背景を透明にする
            </label>
            <input ref={urlInput} aria-label="OBS URL" className="bg-slate-50 text-sm" value={origin + url} readOnly onFocus={e => e.target.select()} />
            <div className="flex flex-wrap gap-2">
              <a className={cn(styles.button, "inline-flex items-center justify-center gap-2 font-semibold")} href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={16} aria-hidden="true" />OBS表示を開く
              </a>
              <button className="inline-flex items-center justify-center gap-2" disabled={busy} onClick={() => void run("output", copyUrl)}>
                <Copy size={16} aria-hidden="true" />OBS URLをコピー
              </button>
            </div>
            {feedback("output")}
          </> : <p className="text-sm text-muted">保存すると、配信用の画面を開いてURLをコピーできます。</p>}
          <details className="border-t border-slate-200 text-sm">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">OBSの設定・使い方</summary>
            <p>OBSブラウザソースは幅1920 × 高さ1080を目安に設定してください。縦連続表示は「対話」からスクロールできます。環境データは内容に応じた高さで表示されます。</p>
            <p className="mt-2">OBS側にも管理者ログインが必要です。最新の作品・集計はページを再読み込みすると反映されます。</p>
          </details>
        </div>
      </div>
    </section>

    <section id="saved-obs" className={cn(styles.panel, "scroll-mt-44")} aria-label="保存済みOBSセット">
      <div className={styles.header}>
        <h2>保存済みOBSセット</h2>
        {pager("セット", sets)}
      </div>
      {feedback("library")}
      {!sets.page.items.length && <p className="text-sm text-muted">このページにセットはありません。</p>}
      {sets.page.items.map(s => <div className={styles.work} key={s.id}>
        <div className="min-w-0 flex-1 basis-60">
          <strong>{s.name}</strong>
          {current?.id === s.id && <span className="ml-2 rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-900">編集中</span>}
          <p className="mt-1 break-words text-sm">{selectedObsContents(s).map(k => OBS_LABELS[k]).join(" → ")}・{modes[obsOptions(s).display_mode]}</p>
          <p className={styles.muted}>更新 {formatJstDateTime(s.updated_at)}（日本時間）</p>
        </div>
        <div className={styles.toolbar}>
          <button disabled={busy} onClick={() => {
            if (confirmLeave()) void run("library", async () => { select(await creatorRead<Selection>("obs-set", s.id)); focusEditor(); });
          }}>再編集</button>
          <a className={cn(styles.button, "inline-flex items-center gap-1.5")} href={obsCompositionUrl(s.id)} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={15} aria-hidden="true" />OBS
          </a>
          <button className="inline-flex items-center gap-1.5 text-rose-700" disabled={busy} onClick={() => remove(s)}>
            <Trash2 size={15} aria-hidden="true" />セットを削除
          </button>
        </div>
      </div>)}
    </section>
  </AdminPageLayout>;
}
