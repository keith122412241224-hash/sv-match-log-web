"use client";

import { useState } from "react";
import { SuggestionDecisionForm } from "@/components/admin/SuggestionDecisionForm";
import { suggestionPauseMessage } from "@/lib/suggestion-decision";
import type { DeckSuggestion } from "@/types/database";

export function SuggestionsPanel({ suggestions, paused }: { suggestions: DeckSuggestion[]; paused: boolean }) {
  // Keep edited names and decision receipts in place across action revalidation.
  const [pending] = useState(() => suggestions.filter((suggestion) => suggestion.status === "pending"));
  const [resolved, setResolved] = useState<Set<string>>(() => new Set());
  const remaining = pending.length - resolved.size;

  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-ink">新規デッキ候補</h2>
          <span role="status" className="rounded-md bg-slate-100 px-2 py-1 text-xs font-bold tabular-nums text-ink">
            未処理 {remaining}件
          </span>
        </div>
        <p className="mt-1 text-sm leading-6 text-muted">ユーザーが提案したデッキです。採用するときは、標準デッキ名を編集できます。</p>
        {paused && <p role="status" className="mt-2 rounded-md bg-amber-50 p-3 text-sm font-semibold text-amber-900">{suggestionPauseMessage}</p>}
      </div>
      <div className="grid gap-3 p-3 sm:p-4">
        {remaining === 0 && <p className="text-sm text-muted">未処理の提案はありません。</p>}
        {pending.map((suggestion) => (
          <SuggestionDecisionForm key={suggestion.id} suggestion={suggestion} paused={paused}
            onResolved={() => setResolved(previous => new Set(previous).add(suggestion.id))} />
        ))}
      </div>
    </section>
  );
}
