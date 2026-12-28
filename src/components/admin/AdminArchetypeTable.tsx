"use client";

import { DeckIcon, isShadowverseClass } from "@/components/ClassIcon";
import { FieldLabel, Input, Select } from "@/components/Field";
import { SHADOWVERSE_CLASSES } from "@/lib/constants";
import { BatchEditor, BatchFooter, BatchSummary, useBatchUpdate } from "./BatchUpdate";
import type { ArchetypeWithAliases } from "@/types/view-models";

export function AdminArchetypeTable({ archetypes }: { archetypes: ArchetypeWithAliases[] }) {
  const batch = useBatchUpdate("archetype", archetypes);
  if (batch.records.length === 0) {
    return <p className="rounded-md border border-slate-200 bg-white p-4 text-sm text-muted">該当する標準デッキはありません。</p>;
  }

  return (
    <form onSubmit={batch.submit} onChange={batch.changed} noValidate aria-busy={batch.pending} className="grid min-w-0 gap-3">
      <BatchSummary batch={batch} kind="archetype" />
      <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        {batch.records.map((deck) => {
          const current = batch.preview(deck);
          return (
            <BatchEditor key={deck.id} {...batch.editor(deck.id)} name={current.name}
              icon={<DeckIcon name={current.name} className={current.class_name} size={32} />}
              details={<>{current.class_name}<span className="ml-3 tabular-nums">表示順 {current.sort_order}</span></>}
              positive={current.is_active} state={current.is_active ? "有効" : "無効"}>
              <input type="hidden" name={`baseline_${deck.id}`} value={batch.baseline(deck)} />
              <input name="archetype_ids" type="hidden" value={deck.id} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_11rem_7rem_auto] lg:items-end">
                <FieldLabel>
                  標準デッキ名
                  <Input name={`name_${deck.id}`} defaultValue={deck.name} required />
                </FieldLabel>
                <FieldLabel>
                  クラス
                  <Select name={`class_name_${deck.id}`} defaultValue={deck.class_name}>
                    {!isShadowverseClass(deck.class_name) && <option value={deck.class_name}>{deck.class_name}</option>}
                    {SHADOWVERSE_CLASSES.map(name => <option key={name} value={name}>{name}</option>)}
                  </Select>
                </FieldLabel>
                <FieldLabel>
                  表示順
                  <Input name={`sort_order_${deck.id}`} type="number" defaultValue={deck.sort_order} required />
                </FieldLabel>
                <label className="flex min-h-11 items-center gap-2 self-end px-2 text-sm font-semibold">
                  <input className="size-4 accent-emerald-700" name={`is_active_${deck.id}`} type="checkbox" defaultChecked={deck.is_active} />
                  有効
                </label>
              </div>
            </BatchEditor>
          );
        })}
      </div>
      <BatchFooter batch={batch} />
    </form>
  );
}
