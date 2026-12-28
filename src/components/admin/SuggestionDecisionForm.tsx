"use client";

import { useRef, useState, type FormEvent } from "react";
import { approveSuggestionAsArchetype, updateSuggestionStatus } from "@/app/admin/actions";
import { ClassIcon } from "@/components/ClassIcon";
import { Input } from "@/components/Field";
import { Button } from "@/components/Button";
import { suggestionMessages, type SuggestionDecision } from "@/lib/suggestion-decision";
import type { DeckSuggestion } from "@/types/database";

type Operation = "approve" | "reject";
const resolvedLabels = new Map([
  ["approved", "採用済み"], ["already_approved", "採用済み"],
  ["rejected", "却下済み"], ["already_rejected", "却下済み"]
]);

export function SuggestionDecisionForm({ suggestion, paused, onResolved }: {
  suggestion: DeckSuggestion;
  paused: boolean;
  onResolved?: () => void;
}) {
  const [pending, setPending] = useState(false), [result, setResult] = useState<SuggestionDecision>();
  const busy = useRef(false), summary = useRef<HTMLParagraphElement>(null);
  const retry = useRef<{ operation: Operation; form: FormData } | null>(null);
  const complete = result && resolvedLabels.get(result.status);
  const unknown = result?.status === "unknown";
  const terminal = !!result && ["conflict", "legacy", "inconsistent", "missing"].includes(result.status);
  const disabled = paused || pending || !!complete || unknown || terminal;

  async function execute(operation: Operation, form: FormData) {
    if (busy.current || paused || complete || terminal) return;
    busy.current = true; setPending(true); retry.current = { operation, form };
    try {
      const value = await (operation === "approve" ? approveSuggestionAsArchetype(form, true) : updateSuggestionStatus(form, true));
      setResult(value ?? { status: "unknown", message: suggestionMessages.unknown });
      if (value && resolvedLabels.has(value.status)) onResolved?.();
    } catch { setResult({ status: "unknown", message: suggestionMessages.unknown }); }
    finally { busy.current = false; setPending(false); requestAnimationFrame(() => summary.current?.focus()); }
  }

  function submit(event: FormEvent<HTMLFormElement>, operation: Operation) {
    event.preventDefault();
    if (disabled || busy.current) return;
    const form = new FormData(event.currentTarget);
    const question = operation === "approve"
      ? `${suggestion.class_name}の「${String(form.get("name") ?? "").trim()}」を標準デッキとして採用しますか？`
      : `${suggestion.class_name}の「${suggestion.suggested_name}」の提案を却下しますか？`;
    if (window.confirm(question)) void execute(operation, form);
  }

  return <article className="grid min-w-0 gap-3 rounded-md border border-slate-200 p-3 sm:p-4" aria-busy={pending}>
    <header className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
        <span aria-hidden="true"><ClassIcon className={suggestion.class_name} size={26} /></span>{suggestion.class_name}
      </span>
      <h3 className="flex-1 break-words font-bold text-ink">{suggestion.suggested_name}</h3>
      {complete && <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-900">{complete}</span>}
    </header>
    {suggestion.memo && <p className="whitespace-pre-wrap break-words rounded-md bg-slate-50 p-3 text-sm leading-6 text-muted">{suggestion.memo}</p>}
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:gap-3">
      <form onSubmit={event => submit(event, "approve")}>
        <fieldset disabled={disabled} className="grid min-w-0 gap-2 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <input name="suggestion_id" type="hidden" value={suggestion.id} />
          <input name="class_name" type="hidden" value={suggestion.class_name} />
          <label className="grid min-w-0 gap-1.5 text-sm font-semibold text-ink">
            標準デッキ名
            <Input name="name" required pattern=".*\S.*" title="空白以外の文字を入力してください。" defaultValue={suggestion.suggested_name} />
          </label>
          <Button type="submit" className="min-h-11" disabled={disabled}>採用</Button>
        </fieldset>
      </form>
      <form onSubmit={event => submit(event, "reject")}>
        <input name="id" type="hidden" value={suggestion.id} /><input name="status" type="hidden" value="rejected" />
        <Button type="submit" variant="secondary" className="min-h-11 text-rose-700" disabled={disabled}>却下</Button>
      </form>
    </div>
    <p ref={summary} tabIndex={-1} role="status" aria-live="polite"
      className={pending || result ? "scroll-mt-40 break-words text-sm font-semibold " + (complete ? "text-emerald-800" : pending ? "text-ink" : "text-rose-700") : "sr-only"}>
      {pending ? "処理結果を確認しています。画面を移動せずにお待ちください。" : result?.message}
      {result?.archetypeId && <span className="mt-1 block break-all text-xs font-normal text-muted">標準デッキID: {result.archetypeId}</span>}
    </p>
    {unknown && <Button type="button" className="min-h-11" disabled={pending || paused} onClick={() => { if (retry.current) void execute(retry.current.operation, retry.current.form); }}>同じ内容で結果を確認・再試行</Button>}
    {result && !complete && <p className="text-xs text-muted">一覧を読み直す場合は、未保存の入力を先に控えてください。</p>}
    <noscript>採用・却下にはJavaScriptが必要です。</noscript>
  </article>;
}
