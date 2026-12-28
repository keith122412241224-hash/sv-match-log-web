"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { SubmitButton } from "@/components/SubmitButton";
import { Button } from "@/components/Button";
import { checkArchetypesBatch, updateArchetypesBatch } from "@/app/admin/actions";
import { batchFields, batchLabels, batchResult, batchSnapshot, batchSummary, readBatchValues, sameBatchValues, type BatchKind, type BatchResult, type BatchRow } from "@/lib/admin-batch";

const pageSize = 8;

export function useBatchUpdate<T extends { id: string; name: string }>(kind: BatchKind, initial: T[]) {
  // Keep the original rows/baselines and unsaved inputs across action revalidation.
  const [records] = useState(initial);
  const [openId, setOpenId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState(new Map<string, T | null>());
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<BatchResult>();
  const busy = useRef(false), dirty = useRef(false), sent = useRef(new FormData());
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setReady(true);
    const unload = (event: BeforeUnloadEvent) => { if (dirty.current || busy.current) event.preventDefault(); };
    const navigate = (event: MouseEvent) => {
      if ((dirty.current || busy.current) && (event.target as Element).closest?.("a[href]") && !window.confirm("未保存または未確認の入力があります。画面を移動しますか？")) event.preventDefault();
    };
    const filter = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLFormElement && target.method === "get" && target.getAttribute("action") === "/admin"
        && (dirty.current || busy.current) && !window.confirm("絞り込むと未保存の入力が失われます。移動しますか？")) event.preventDefault();
    };
    document.addEventListener("submit", filter, true);
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", navigate, true);
    return () => { window.removeEventListener("beforeunload", unload); document.removeEventListener("click", navigate, true); document.removeEventListener("submit", filter, true); };
  }, []);
  const status = (id: string) => result?.rows.find(row => row.id === id);
  const retryable = (row?: BatchRow) => !row || row.status === "validation" || row.status === "database";
  const locked = (id: string) => pending || !retryable(status(id));
  // Previews are independent of the original baseline and submitted fields.
  // Keep invalid entries in the actual inputs until the server reports the error.
  const modified = (id: string) => drafts.has(id) && status(id)?.status !== "success";
  const unsaved = result ? result.total - result.succeeded : drafts.size;
  // Pagination changes visibility only. Search the original names so an edit
  // cannot make its own row disappear. All rows stay mounted in the same form.
  const query = search.trim().toLowerCase();
  const list = query ? records.filter(row => row.name.toLowerCase().includes(query)) : records;
  const visible = new Set(list.slice(page * pageSize, (page + 1) * pageSize).map(row => row.id));
  const unsavedRows = records.filter(row => result ? status(row.id)?.status !== "success" : modified(row.id));
  function jump(id: string) {
    let index = list.findIndex(row => row.id === id);
    if (index < 0) {
      index = records.findIndex(row => row.id === id);
      if (index < 0) return;
      setSearch("");
    }
    setPage(Math.floor(index / pageSize));
    setOpenId(id);
    requestAnimationFrame(() => {
      const target = document.getElementById(`batch-toggle-${id}`);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    });
  }
  function editor(id: string) {
    return {
      id, row: status(id), locked: locked(id), modified: modified(id), hidden: !visible.has(id),
      open: openId === id, toggle: () => setOpenId(value => value === id ? null : id)
    };
  }
  function changed(event: FormEvent<HTMLFormElement>) {
    const target = event.target;
    const id = target instanceof Element ? target.closest<HTMLElement>("[data-batch-id]")?.dataset.batchId : undefined;
    const record = records.find(row => row.id === id);
    if (!record || !id) return;
    const next = new Map(drafts);
    try {
      const values = readBatchValues(kind, new FormData(event.currentTarget), id);
      if (sameBatchValues(batchSnapshot(kind, record), values)) next.delete(id);
      else next.set(id, { ...record, ...values });
    } catch {
      next.set(id, null);
    }
    dirty.current = result ? result.succeeded < result.total : next.size > 0;
    setDrafts(next);
  }
  function selectRows(form: FormData, ids: string[]) {
    const selected = new FormData();
    for (const id of ids) {
      selected.append(`${kind}_ids`, id);
      for (const key of [...batchFields[kind], "baseline"]) {
        const value = form.get(`${key}_${id}`);
        if (value !== null) selected.set(`${key}_${id}`, value);
      }
    }
    return selected;
  }
  async function execute(form: FormData, check: boolean) {
    if (busy.current) return;
    busy.current = true; setPending(true);
    const ids = form.getAll(`${kind}_ids`).map(String);
    for (const [key, value] of form) if (key !== `${kind}_ids`) sent.current.set(key, value);
    // Unchecked checkboxes must also replace the previous submitted snapshot.
    for (const id of ids) for (const key of batchFields[kind]) if (!form.has(`${key}_${id}`)) sent.current.delete(`${key}_${id}`);
    let received: BatchResult;
    try {
      if (kind === "environment") {
        form.set("operation", check ? "check" : "update");
        const response = await fetch("/admin/environments", { method: "POST", headers: { Accept: "application/json" }, body: form });
        if (!response.ok) throw Error();
        received = await response.json();
      } else received = check ? await checkArchetypesBatch(form) : await updateArchetypesBatch(form, true);
      if (!received || !Array.isArray(received.rows) || received.rows.length !== ids.length || ids.some(id => received.rows.filter(row => row.id === id).length !== 1)) throw Error();
    } catch {
      received = batchResult(kind, ids.map(id => ({ id, label: String(form.get(`name_${id}`) ?? ""), status: "unknown", message: "応答を確認できません。接続・管理者ログインを確認し、再送前に保存状態を確認してください。" })));
    }
    const merged = batchResult(kind, [...(result?.rows.filter(row => !ids.includes(row.id)) ?? []), ...received.rows]);
    dirty.current = merged.succeeded !== merged.total;
    setResult(merged); busy.current = false; setPending(false);
    requestAnimationFrame(() => summary.current?.focus());
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    if ((event.nativeEvent as SubmitEvent).submitter?.hasAttribute("data-batch-delete")) return;
    event.preventDefault();
    if (busy.current || !ready) return;
    const ids = records.filter(row => retryable(status(row.id))).map(row => row.id);
    void execute(selectRows(new FormData(event.currentTarget), ids), false);
  }
  const check = () => execute(selectRows(sent.current, result?.rows.filter(row => row.status === "unknown").map(row => row.id) ?? []), true);
  return { records, pending, result, summary, status, submit, check, changed, editor, unsaved,
    unsavedRows, jump, page, pages: Math.ceil(list.length / pageSize), count: list.length, search,
    filter: (value: string) => { setSearch(value); setPage(0); },
    goTo: (value: number) => {
      setPage(value);
      requestAnimationFrame(() => summary.current?.scrollIntoView({ block: "start" }));
    },
    preview: (row: T) => drafts.get(row.id) ?? row,
    baseline: (row: T) => JSON.stringify(batchSnapshot(kind, row)),
    canSubmit: ready && !pending && records.some(row => retryable(status(row.id))),
    label: pending ? "処理中..." : result ? "未保存の行だけ再試行" : kind === "environment" ? "環境を一括更新" : "一括更新",
    reload: () => { if (!dirty.current || window.confirm("未保存の入力を控えましたか？画面を読み直すと入力は破棄されます。")) { dirty.current = false; window.location.reload(); } }
  };
}

type EditorProps = ReturnType<ReturnType<typeof useBatchUpdate>["editor"]> & {
  name: string; state: string; positive: boolean; details: ReactNode; icon?: ReactNode; children: ReactNode;
};

export function BatchEditor({ id, row, name, state, positive, details, icon, modified, locked, children, hidden, open, toggle }: EditorProps) {
  const issue = row && row.status !== "success";
  return (
    <section data-batch-id={id} hidden={hidden} className="min-w-0">
      <button id={`batch-toggle-${id}`} type="button" aria-expanded={open} aria-controls={`batch-edit-${id}`}
        onClick={toggle}
        className="flex min-h-14 w-full scroll-mt-44 items-center gap-2 px-3 py-3 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-700 sm:gap-3 sm:px-4">
        {icon && <span aria-hidden="true" className="hidden shrink-0 min-[360px]:inline-flex">{icon}</span>}
        <span className="grid min-w-0 flex-1 gap-1 [overflow-wrap:anywhere]">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-bold text-ink sm:text-base">{name}</span>
            {issue ? <span className="rounded bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700">{batchLabels[row.status]}</span>
              : modified ? <span className="rounded bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900">未保存</span>
              : row && <span className="text-xs font-semibold text-emerald-800">保存済み</span>}
          </span>
          <span className="text-xs leading-5 text-muted">{details}</span>
        </span>
        <span className={`shrink-0 rounded px-2 py-1 text-xs font-semibold ${positive ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-muted"}`}>{state}</span>
        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-muted">
          <span className="max-sm:sr-only">{open ? "閉じる" : locked ? "確認" : "編集"}</span>
          <ChevronDown size={17} aria-hidden="true" className={open ? "rotate-180" : ""} />
        </span>
      </button>
      {row && <p id={`batch-result-${id}`} hidden={!issue && !open} className={`px-4 pb-3 text-sm [overflow-wrap:anywhere] ${issue ? "text-rose-700" : "text-emerald-800"}`}>
        {row.label}　{row.message}
      </p>}
      {/* Collapsing hides controls visually without disabling them or losing their FormData. */}
      <fieldset id={`batch-edit-${id}`} hidden={!open} disabled={locked} aria-label={`${name}の編集`}
        aria-describedby={row ? `batch-result-${id}` : undefined}
        className="min-w-0 border-t border-slate-200 bg-slate-50 p-3 sm:p-4">
        {children}
      </fieldset>
    </section>
  );
}

type BatchControls = Omit<ReturnType<typeof useBatchUpdate>, "preview" | "baseline">;

function BatchPages({ batch, bottom = false }: { batch: BatchControls; bottom?: boolean }) {
  if (batch.pages <= 1) return null;
  return <nav aria-label={bottom ? "一覧下のページ切り替え" : "一覧のページ切り替え"} className="flex flex-wrap items-center justify-center gap-2">
    <Button type="button" variant="secondary" className="min-h-11 gap-1 px-2" disabled={batch.pending || batch.page === 0}
      onClick={() => batch.goTo(batch.page - 1)}><ChevronLeft size={16} aria-hidden="true" />前へ</Button>
    <select className="min-h-11 rounded-md border border-slate-300 bg-white px-2 text-sm tabular-nums" aria-label="ページ"
      value={batch.page} disabled={batch.pending} onChange={event => batch.goTo(Number(event.target.value))}>
      {Array.from({ length: batch.pages }, (_, i) => <option key={i} value={i}>{i + 1} / {batch.pages}</option>)}
    </select>
    <Button type="button" variant="secondary" className="min-h-11 gap-1 px-2" disabled={batch.pending || batch.page === batch.pages - 1}
      onClick={() => batch.goTo(batch.page + 1)}>次へ<ChevronRight size={16} aria-hidden="true" /></Button>
  </nav>;
}

function SaveBatch({ batch }: { batch: BatchControls }) {
  return <SubmitButton className="min-h-11" disabled={!batch.canSubmit} pendingLabel="一括更新中..." type="submit">{batch.label}</SubmitButton>;
}

export function BatchSummary({ batch, kind }: { batch: BatchControls; kind: BatchKind }) {
  const many = batch.records.length > pageSize;
  return <>
    <noscript><p>入力を保持して結果を確認するため、一括更新にはJavaScriptが必要です。</p></noscript>
    <div ref={batch.summary} tabIndex={-1} className="min-w-0 scroll-mt-44 rounded-lg border border-slate-200 bg-white p-3 text-sm sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="status" aria-live="polite">
          {batch.pending ? "保存結果を確認しています。画面を移動せずにお待ちください。"
            : batch.result ? batchSummary(batch.result, kind)
            : <>
              <span className="font-bold">全{batch.records.length}件</span>
              {batch.unsaved > 0 && <span className="ml-2 font-semibold text-amber-900">未保存 {batch.unsaved}件</span>}
              <span className="mt-1 block text-xs leading-5 text-muted sm:ml-3 sm:inline">{many ? "全ページの内容をまとめて保存します。" : "行を開いて編集し、一覧の全件を一括更新します。"}</span>
            </>}
        </div>
        {!batch.result || batch.canSubmit ? <SaveBatch batch={batch} /> : null}
      </div>
      {many && <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {kind === "environment" && <input type="search" value={batch.search} disabled={batch.pending} aria-label="環境名で検索"
            placeholder="環境名で検索" className="min-h-11 w-48 max-w-full rounded-md border border-slate-300 bg-white px-3 text-base"
            onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} onChange={event => batch.filter(event.target.value)} />}
          <span role="status" className="text-xs tabular-nums text-muted">{batch.count === 0 ? "該当する環境はありません。" :
            `${batch.page * pageSize + 1}〜${Math.min((batch.page + 1) * pageSize, batch.count)}件目 / ${batch.count}件`}</span>
        </div>
        <BatchPages batch={batch} />
      </div>}
      {!!batch.unsaved && <select aria-label="未保存の行へ移動" value="" disabled={batch.pending}
        onChange={event => batch.jump(event.target.value)} className="mt-2 min-h-11 max-w-full rounded-md border border-slate-300 bg-white px-2">
        <option value="">未保存の行へ移動（{batch.unsaved}件）</option>
        {batch.unsavedRows.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select>}
      {batch.result && <div className="mt-2 flex flex-wrap gap-2">
        {!!batch.result.unknown && <Button type="button" disabled={batch.pending} onClick={() => void batch.check()}>未確認の保存状態を確認</Button>}
        <Button type="button" disabled={batch.pending} variant="secondary" onClick={batch.reload}>保存値を読み直す</Button>
      </div>}
      {batch.result && !!batch.unsaved && <p className="mt-2">未保存の入力はこの画面に残っています。画面を離れる前に必要な入力を控えてください。</p>}
    </div>
  </>;
}

export function BatchFooter({ batch }: { batch: BatchControls }) {
  return <>
    <BatchPages batch={batch} bottom />
    {!!batch.unsaved && (batch.canSubmit || batch.pending) && <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
      <span className="text-sm font-semibold text-amber-900">未保存 {batch.unsaved}件</span>
      <SaveBatch batch={batch} />
    </div>}
  </>;
}
