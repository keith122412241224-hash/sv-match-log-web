"use client";

import { useRef, useState } from "react";
import { saveDeckBuild } from "@/app/decks/actions";
import { isOtherDeck } from "@/lib/other-decks";
import { Button } from "@/components/Button";
import type { MemberDeckState } from "@/lib/member-decks";
import type { matchBuildChoice } from "@/lib/match-build";

export function MatchBuildField({ deckId, deckName, choice, onChange, onCreated, disabled }: {
  deckId: string;
  deckName: string;
  choice: ReturnType<typeof matchBuildChoice>;
  onChange: (id: string) => void;
  onCreated?: (state: MemberDeckState) => void;
  disabled: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    if (busy || disabled || !onCreated || !name.trim()) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("archetype_id", deckId);
      form.set("name", name.trim());
      const result = await saveDeckBuild(form);
      if (!result.ok) { setError(result.message); return; }
      onCreated(result.state);
      if (result.buildId) onChange(result.buildId);
      dialog.current?.close();
    } catch {
      setError("登録結果を確認できませんでした。デッキ管理で構築を確認してください。");
    } finally { setBusy(false); }
  }

  if (choice.missing) return <p role="status" className="text-sm text-amber-900">当時の構築を取得できないため、構築を変更せずに保存します。</p>;
  // An original deck can be named on the first entry without leaving the form.
  if (!choice.options.length && !(onCreated && isOtherDeck(deckName))) return null;
  return <div className="-mt-2 min-w-0">
    <label className="flex min-w-0 items-center gap-3 pl-3 text-sm font-semibold">
      <span className="shrink-0 text-muted">構築</span>
      <select name="my_build_id" value={choice.value} disabled={disabled}
        className="min-h-11 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 text-base font-normal text-ink sm:text-sm"
        onChange={event => {
          if (event.target.value !== "new") { onChange(event.target.value); return; }
          setName("");
          setError("");
          dialog.current?.showModal();
        }}>
        {choice.options.map(build => <option key={build.id} value={build.id}>{build.name}{build.archived && "（非表示）"}</option>)}
        <option value="">構築指定なし</option>
        {onCreated && <option value="new">＋ 新しい構築を登録</option>}
      </select>
    </label>
    {onCreated && <dialog ref={dialog} aria-label="新しい構築を登録"
      onCancel={event => { if (busy) event.preventDefault(); }}
      className="fixed m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-slate-200 bg-white p-5 text-ink shadow-xl backdrop:bg-slate-900/40">
      <h2 className="text-lg font-bold">新しい構築を登録</h2>
      <p className="mt-1 break-words text-sm text-muted">{deckName}</p>
      <label className="mt-4 grid gap-1 text-sm font-semibold">構築名
        <input className="min-h-11 min-w-0 rounded-md border border-slate-300 bg-white px-3 text-base font-normal"
          value={name} onChange={event => setName(event.target.value)} maxLength={40}
          disabled={busy} placeholder="例：アリス採用型" onKeyDown={event => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); void create(); }
          }} />
      </label>
      {error && <p className="mt-2 break-words text-sm text-red-800" role="alert">{error}</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button type="button" disabled={busy} variant="secondary" onClick={() => dialog.current?.close()}>キャンセル</Button>
        <Button type="button" disabled={busy || !name.trim()} onClick={() => void create()}>{busy ? "登録中…" : "登録して使用"}</Button>
      </div>
    </dialog>}
  </div>;
}
