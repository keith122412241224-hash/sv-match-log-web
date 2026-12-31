"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Archive, BarChart3, BookOpen, CheckCircle2, ChevronDown, ChevronRight, Circle, ListPlus, Plus, Star, X } from "lucide-react";
import { setActiveBuild, setBuildArchived, setDeckFavorite, saveDeckBuild } from "@/app/decks/actions";
import { ClassIcon, DeckIcon } from "@/components/ClassIcon";
import { groupDecks, type SelectableDeck } from "@/components/DeckSelectDialog";
import { isOtherDeck } from "@/lib/other-decks";
import { guideHref } from "@/lib/deck-guide-paths";
import type { MemberBuild, MemberDeckState } from "@/lib/member-decks";
import { BuildEditor } from "./BuildEditor";

const heading = "flex min-h-14 items-center gap-2 px-4 py-2 font-bold";
const row = "flex min-h-12 flex-1 items-center gap-2 rounded-lg px-2 text-left hover:bg-slate-50";
const action = "inline-flex min-h-11 items-center justify-center gap-1 rounded-lg px-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50";
const panel = "min-w-0 rounded-lg border border-slate-200 bg-white";

type Props = { decks: SelectableDeck[]; initial: MemberDeckState; children: ReactNode };
type Mutation = () => ReturnType<typeof setDeckFavorite>;

export function MyDecks({ decks, initial, children }: Props) {
  const [state, setState] = useState(initial);
  const [selected, select] = useState<SelectableDeck>();
  const [editing, edit] = useState<MemberBuild | "new">();
  const [imageVersion, setImageVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dirty = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const others = decks.filter(deck => isOtherDeck(deck.name)).length;
  const mine = decks.filter(deck => state.favorites.includes(deck.id) || state.builds.some(b => b.archetype_id === deck.id));
  const inactive = state.inactiveDecks ?? [];
  const past = selected && !decks.some(deck => deck.id === selected.id);
  const builds = state.builds.filter(b => b.archetype_id === selected?.id);
  const visible = builds.filter(b => !b.archived);
  const archived = builds.filter(b => b.archived);
  const active = selected && state.active[selected.id];
  const guide = selected && guideHref({ name: selected.name, className: selected.class_name });

  useEffect(() => {
    if (!selected) return;
    const modal = dialog.current!;
    modal.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { modal.close(); document.body.style.overflow = overflow; };
  }, [selected]);

  useEffect(() => {
    if (!notice) return;
    const hide = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(hide);
  }, [notice]);

  async function change(mutate: Mutation, message: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await mutate();
      if (!result.ok) {
        const current = result.conflict;
        if (current && editing && editing !== "new") {
          const latest = current.builds.find(item => item.id === editing.id);
          if (latest) {
            setState(current);
            return latest;
          }
        }
        setError(result.message);
        return;
      }
      setState(result.state);
      setNotice(message);
      dirty.current = false;
      edit(undefined);
    } catch {
      setError("保存結果を確認できませんでした。ページを再読み込みして確認してください。");
    } finally { setBusy(false); }
  }

  function open(deck: SelectableDeck) {
    setNotice("");
    setError("");
    select(deck);
  }

  function leave() {
    if (busy || (dirty.current && !window.confirm("編集中の変更を破棄しますか？"))) return;
    dirty.current = false;
    setError("");
    setNotice("");
    if (editing) edit(undefined);
    else select(undefined);
  }

  function beginEdit(build: MemberBuild) {
    setError("");
    setImageVersion(Date.now());
    edit(build);
  }

  function favorite(deck: SelectableDeck) {
    const starred = state.favorites.includes(deck.id);
    return <button type="button" disabled={busy} aria-pressed={starred} aria-label={deck.name + "のお気に入り"}
      className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-amber-50 aria-pressed:text-amber-800 disabled:opacity-60"
      onClick={() => change(() => setDeckFavorite(deck.id, !starred), starred ? "お気に入りを解除しました。" : "お気に入りに追加しました。")}>
      <Star size={21} fill={starred ? "currentColor" : "none"} aria-hidden />
    </button>;
  }

  const feedback = error ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
    : <p role="status" className="text-xs text-emerald-700 empty:hidden">{busy ? "保存中…" : notice}</p>;

  return <>
    <section aria-labelledby="my-decks-heading" className={panel}>
      <div className={heading}>
        <Star aria-hidden size={19} className="text-amber-800" fill="currentColor" />
        <h2 id="my-decks-heading" className="flex-1">マイデッキ</h2>
        {!state.unavailable && <a href="#standard-decks-heading" className={action}><Plus size={16} aria-hidden />デッキを追加</a>}
      </div>
      <div className="grid gap-2 px-3 pb-4 sm:px-4">
        {state.unavailable ? <p role="alert" className="text-sm text-amber-800">マイデッキを読み込めませんでした。再読み込みしてください。</p> : <>
          <p className="text-sm leading-relaxed text-muted">★を付けたデッキは戦績入力で優先表示されます。デッキ名を押すと構築を登録できます。</p>
          {mine.length > 0 && <div className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {mine.map(deck => {
              const current = state.builds.find(b => b.id === state.active[deck.id]);
              return <div key={deck.id} className={panel + " flex items-center p-1"}>
                <button type="button" aria-haspopup="dialog" className={row + " py-1"} onClick={() => open(deck)}>
                  <DeckIcon name={deck.name} className={deck.class_name} size={40} />
                  <span className="grid flex-1 gap-0.5 [overflow-wrap:anywhere]">
                    <strong className="text-sm">{deck.name}</strong>
                    {current ? <span className="text-xs font-semibold text-emerald-700">使用中　{current.name}</span>
                      : <span className="text-xs text-muted">構築指定なし</span>}
                  </span>
                  <ChevronRight size={16} aria-hidden className="shrink-0 text-muted" />
                </button>
                {favorite(deck)}
              </div>;
            })}
          </div>}
          {inactive.length > 0 && <details className="text-sm">
            <summary className="cursor-pointer py-3 font-semibold text-muted">過去のデッキ（{inactive.length}）</summary>
            <div className="grid max-h-60 gap-1 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {inactive.map(deck => <div key={deck.id} className={panel + " flex items-center"}>
                <button type="button" aria-haspopup="dialog" className={row} onClick={() => open(deck)}>
                  <DeckIcon name={deck.name} className={deck.class_name} />
                  <span className="flex-1 font-semibold [overflow-wrap:anywhere]">{deck.name}</span>
                  <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden />
                </button>
                {state.favorites.includes(deck.id) && favorite(deck)}
              </div>)}
            </div>
          </details>}
          {!selected && (notice || error) && <div className="fixed inset-x-3 bottom-4 z-30 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] items-center rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg">
            {feedback}
            {error && <button type="button" aria-label="エラーを閉じる" className="grid size-11 shrink-0 place-items-center"
              onClick={() => setError("")}><X size={18} aria-hidden /></button>}
          </div>}
        </>}
      </div>
    </section>

    {children}

    <section aria-labelledby="standard-decks-heading" className={panel}>
      <h2 id="standard-decks-heading" className={heading + " scroll-mt-44 border-b border-slate-200"}>標準デッキ一覧（{decks.length - others}デッキ）</h2>
      <div className="grid gap-2 p-3 sm:p-4">
        {others > 0 && <p className="text-sm leading-relaxed text-muted">一覧にないデッキは各クラスの末尾にある「その他」を選び、構築名を付けて戦績を分けられます。</p>}
        {!decks.length && <p className="text-sm text-muted">標準デッキがまだ登録されていません。</p>}
        {groupDecks(decks).map(({ className, decks: group }) =>
          <details className="group/class min-w-0 rounded-md border border-slate-200" key={className}>
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 rounded-md px-3 py-3 text-sm text-ink hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-700 [&::-webkit-details-marker]:hidden">
              <ChevronDown size={16} className="shrink-0 -rotate-90 group-open/class:rotate-0" aria-hidden />
              <span className="shrink-0" aria-hidden><ClassIcon className={className} size={28} /></span>
              <h3 className="min-w-0 flex-1 break-words font-bold [overflow-wrap:anywhere]">{className || "クラス未設定"}</h3>
              <span className="shrink-0 text-xs text-muted">{group.filter(deck => !isOtherDeck(deck.name)).length}デッキ{group.some(deck => isOtherDeck(deck.name)) && " ＋ その他"}</span>
            </summary>
            <div className="grid gap-2 border-t border-slate-200 p-2 sm:grid-cols-2 lg:grid-cols-3">
              {group.map(deck => <div key={deck.id} className={panel + " flex items-center" + (isOtherDeck(deck.name) ? " border-dashed" : "")}>
                <button type="button" aria-haspopup="dialog" className={row} onClick={() => open(deck)}>
                  <DeckIcon name={deck.name} className={className} />
                  <div className="break-words text-sm font-semibold text-ink [overflow-wrap:anywhere]">{deck.name}</div>
                  <ChevronRight size={16} className="ml-auto shrink-0 text-muted" aria-hidden />
                </button>
                {!state.unavailable && favorite(deck)}
              </div>)}
            </div>
          </details>
        )}
      </div>
    </section>

    {selected && <dialog ref={dialog} aria-labelledby="my-deck-name" onCancel={e => { e.preventDefault(); leave(); }}
      className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white p-0 text-ink shadow-xl backdrop:bg-slate-900/40 open:flex">
      <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-3 py-2">
        <DeckIcon name={selected.name} className={selected.class_name} size={36} />
        <h2 id="my-deck-name" className="flex-1 font-bold [overflow-wrap:anywhere]">{selected.name}</h2>
        {!editing && !state.unavailable && (!past || state.favorites.includes(selected.id)) && favorite(selected)}
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-slate-100"
          disabled={busy} aria-label={editing ? "構築一覧に戻る" : "閉じる"} onClick={leave}><X size={21} aria-hidden /></button>
      </div>
      {editing ? <BuildEditor deck={selected} imageVersion={imageVersion} build={editing === "new" ? undefined : editing} dirty={dirty} busy={busy} error={error}
        onCancel={leave} onSubmit={form => change(() => saveDeckBuild(form), editing === "new" ? "構築を登録しました。" : "構築を更新しました。")} /> :
        past ? <div className="grid gap-2 overflow-y-auto p-4">
          <p className="text-sm text-muted">現在は戦績入力に使えないデッキです。保存済みのレシピを確認・編集できます。</p>
          {feedback}
          {builds.map(build => <div key={build.id} className={panel + " flex items-center gap-2 px-2"}>
            <span className="flex-1 text-sm font-semibold [overflow-wrap:anywhere]">{build.name}</span>
            <button type="button" className={action + " shrink-0"} disabled={busy} aria-label={build.name + "のレシピ・編集"}
              onClick={() => beginEdit(build)}>レシピ・編集</button>
          </div>)}
          {!builds.length && <p className="py-2 text-sm">保存した構築はありません。</p>}
        </div> :
        <div className="grid gap-4 overflow-y-auto p-3 sm:p-5">
          <nav className="flex flex-wrap gap-2" aria-label="デッキの関連ページ">
            <Link className={action + " flex-1 whitespace-nowrap bg-emerald-50"} prefetch={false} href={"/matches?deck=" + selected.id}><ListPlus size={16} aria-hidden />戦績入力</Link>
            <Link className={action + " flex-1 whitespace-nowrap bg-emerald-50"} prefetch={false} href={"/analysis?myDeck=" + selected.id + "#my-builds"}><BarChart3 size={16} aria-hidden />戦績分析</Link>
            {guide && <Link className={action + " flex-1 whitespace-nowrap bg-emerald-50"} prefetch={false} href={guide}><BookOpen size={16} aria-hidden />攻略</Link>}
          </nav>
          {state.unavailable ? <p className="text-sm text-amber-800">構築を読み込めませんでした。</p> : <>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h3 className="font-bold">構築</h3>
                <button type="button" disabled={busy} className={action} onClick={() => { setError(""); edit("new"); }}><Plus size={17} aria-hidden />構築を追加</button>
              </div>
              <p className="text-xs leading-relaxed text-muted">選んだ構築を次の戦績入力で自動選択します。</p>
            </div>
            {feedback}
            <div className="grid gap-2">
              {[...visible, null].map(build => {
                const current = (active ?? null) === (build?.id ?? null);
                return <div key={build?.id ?? "none"} className={"flex items-center rounded-lg border px-1 " +
                  (current ? "border-emerald-300 bg-emerald-50" : "border-slate-200")}>
                  <button type="button" disabled={busy} aria-pressed={current} className="flex min-h-14 flex-1 items-center gap-2 p-2 text-left text-sm font-semibold [overflow-wrap:anywhere]"
                    onClick={() => { if (!current) change(() => setActiveBuild(selected.id, build?.id ?? null), "使用する構築を変更しました。"); }}>
                    {current ? <CheckCircle2 size={19} className="shrink-0 text-emerald-700" aria-hidden />
                      : <Circle size={19} className="shrink-0 text-muted" aria-hidden />}
                    <span>{build?.name ?? "構築指定なし"}{current && <span className="block text-xs text-emerald-700">使用中</span>}</span>
                  </button>
                  {build && <button type="button" className={action + " shrink-0"} disabled={busy} aria-label={build.name + "のレシピ・編集"}
                    onClick={() => beginEdit(build)}>レシピ・編集</button>}
                </div>;
              })}
            </div>
            {visible.length > 0 && <p className="text-xs leading-relaxed text-muted">構築を変えて成績を比較する場合は、新しい構築として追加してください。</p>}
            {archived.length > 0 && <details>
              <summary className="cursor-pointer py-3 text-sm font-semibold text-muted">非表示の構築（{archived.length}）</summary>
              {archived.map(b => <div key={b.id} className="flex items-center gap-2 border-t border-slate-200 text-sm">
                <span className="flex-1 [overflow-wrap:anywhere]">{b.name}</span>
                <button type="button" disabled={busy} className={action} onClick={() => change(() => setBuildArchived(b.id, false), "構築を再表示しました。")}>再表示</button>
              </div>)}
            </details>}
            {visible.length > 0 && <details>
              <summary className="cursor-pointer py-3 text-sm font-semibold text-muted">構築を整理する</summary>
              <p className="mb-2 text-xs text-muted">非表示にしても過去の戦績は残ります。</p>
              {visible.map(b => <div key={b.id} className="flex items-center gap-2 border-t border-slate-200 text-sm">
                <span className="flex-1 [overflow-wrap:anywhere]">{b.name}</span>
                <button type="button" disabled={busy} className={action} onClick={() => change(() => setBuildArchived(b.id, true), "構築を非表示にしました。")}><Archive size={15} aria-hidden />非表示</button>
              </div>)}
            </details>}
          </>}
        </div>}
    </dialog>}
  </>;
}
