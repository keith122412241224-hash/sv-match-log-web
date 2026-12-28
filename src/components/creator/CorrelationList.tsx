"use client";
import { AdminPageLayout } from "@/components/AppHeader";
import { ArrowLeft, ExternalLink, ImagePlus, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import type { CorrelationSummary } from "@/lib/creator/independent-server";
import type { CreatorPage } from "@/lib/creator/pagination";
import { CreatorPager, useCreatorPage } from "./CreatorPager";
import styles from "./Creator.module.css";
import ui from "./Correlation.module.css";

const displayTitle = (work: CorrelationSummary) => work.title || "無題の相関図";
const normalize = (value: string) => value.trim().normalize("NFKC").toLowerCase();

export function CorrelationList({ initial }: { initial: CreatorPage<CorrelationSummary> }) {
  const list = useCreatorPage<CorrelationSummary, CreatorPage<CorrelationSummary>>("correlations", initial);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [query, setQuery] = useState(""), [origin, setOrigin] = useState("all");
  const running = useRef(false);
  const matches = list.page.items.filter(work =>
    (origin === "all" || Boolean(work.tier_work_id) === (origin === "tier")) &&
    normalize(displayTitle(work)).includes(normalize(query))
  );
  async function run(task: () => Promise<void>) {
    if (running.current) return;
    running.current = true; setBusy(true); setError("");
    try { await task(); } catch (e) { setError(e instanceof Error ? e.message : "処理に失敗しました。"); }
    finally { running.current = false; setBusy(false); }
  }
  function remove(work: CorrelationSummary) {
    if (!window.confirm(`「${displayTitle(work)}」を削除しますか？OBSセットで使用中の場合は削除できません。`)) return;
    void run(async () => {
      const response = await fetch("/admin/creator/api", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete-correlation", id: work.id, revision: work.revision })
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      const emptyLastPage = list.index > 0 && list.page.items.length === 1 && !list.page.nextCursor;
      await list.load(emptyLastPage ? list.index - 1 : list.index);
    });
  }
  return <AdminPageLayout className={`${styles.page} ${ui.list} ${ui.editor}`} canLeave={() => !busy && !running.current}>
    <header className={styles.header}>
      <h1>相関図メーカー</h1>
      <Link href="/admin?section=tools" prefetch={false} className={styles.button} aria-disabled={busy}
        onClick={e => { if (busy || running.current) e.preventDefault(); }}>
        <ArrowLeft size={16} className="mr-1 inline" aria-hidden="true" />管理ホームへ戻る
      </Link>
    </header>
    <div className={ui.rowActions}>
      <Link className={`${styles.button} ${styles.primary}`} prefetch={false} href="/admin/creator/correlation/new">
        <Plus size={17} aria-hidden="true" />新しい相関図
      </Link>
      <Link className={styles.button + " font-semibold text-emerald-800"} prefetch={false} href="/admin/creator/correlation/new?review=1">総合環境評価から作成</Link>
      <Link className={styles.button} prefetch={false} href="/admin/creator/tier">Tier表から相関図を作成</Link>
      <Link className={styles.button} prefetch={false} href="/admin/creator/images">
        <ImagePlus size={16} aria-hidden="true" />共通画像ライブラリ
      </Link>
    </div>
    {error && !list.error && <p role="alert" className={`${styles.notice} ${styles.error}`}>{error}</p>}
    <section className={styles.panel} aria-label="保存済み相関図" aria-busy={busy}>
      <div className={ui.head}>
        <h2>保存済み相関図</h2>
        <span className={styles.muted} aria-live="polite">このページの {matches.length} / {list.page.items.length} 件</span>
      </div>
      {!!list.page.items.length && <div className={ui.bar}>
        <label>このページのタイトルを検索
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="相関図のタイトル" />
        </label>
        <label>作成元
          <select value={origin} onChange={e => setOrigin(e.target.value)}>
            <option value="all">すべて</option><option value="tier">Tier表から作成</option><option value="independent">独立した相関図</option>
          </select>
        </label>
      </div>}
      {!list.page.items.length ? <p className={styles.muted}>このページに相関図はありません。</p> :
        !matches.length && <div className={styles.toolbar}>
          <p>このページに条件に合う相関図はありません。</p>
          <button onClick={() => { setQuery(""); setOrigin("all"); }}>絞り込みを解除</button>
        </div>}
      <div>
        {matches.map(work => <div className={ui.saved} key={work.id}>
          <div>
            <strong>{displayTitle(work)}</strong>
            <div className={styles.toolbar}>
              <span className={ui.badge}>{work.tier_work_id ? "Tier表から作成" : "独立した相関図"}</span>
              <time className={styles.muted} dateTime={work.updated_at}>更新 {new Date(work.updated_at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}（日本時間）</time>
            </div>
          </div>
          <div className={ui.rowActions} role="group" aria-label={displayTitle(work)}>
            <Link href={`/admin/creator/correlation/${work.id}`} prefetch={false} className={styles.button}
              onClick={event => { if (running.current) event.preventDefault(); }}>
              <Pencil size={15} aria-hidden="true" />編集
            </Link>
            <a href={`/admin/obs/correlation-work/${work.id}`} className={styles.button} target="_blank" rel="noreferrer">
              OBS<ExternalLink size={15} aria-hidden="true" />
            </a>
            <button className={ui.danger} disabled={busy} onClick={() => remove(work)}>削除</button>
          </div>
        </div>)}
      </div>
      <CreatorPager label="相関図" index={list.index} hasNext={!!list.page.nextCursor} busy={busy} loading={list.loading}
        error={list.error} onPage={i => void run(() => list.load(i))} onRetry={() => void run(() => list.load(list.retryTarget))} />
    </section>
  </AdminPageLayout>;
}
