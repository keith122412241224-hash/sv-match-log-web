import { Plus } from "lucide-react";
import { createArchetype } from "@/app/admin/actions";
import { ClassIcon } from "@/components/ClassIcon";
import { FieldLabel, Input } from "@/components/Field";
import { SubmitButton } from "@/components/SubmitButton";
import { SHADOWVERSE_CLASSES } from "@/lib/constants";

export function CreateArchetypeForm() {
  return (
    <form action={createArchetype} className="grid gap-5 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink">クラス <span className="text-xs text-rose-700">必須</span></legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
          {SHADOWVERSE_CLASSES.map((className, index) => (
            <label key={className} className="cursor-pointer">
              <input type="radio" className="peer sr-only" name="class_name" value={className} defaultChecked={index === 0} required />
              <span className="flex min-h-12 items-center justify-center gap-1 rounded-md border border-slate-200 px-1 text-sm font-medium hover:bg-slate-50 peer-checked:border-emerald-700 peer-checked:bg-emerald-50 peer-checked:font-bold peer-checked:text-emerald-900 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-emerald-700">
                <span aria-hidden="true"><ClassIcon className={className} size={24} /></span>
                {className}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <FieldLabel>
          <span>標準デッキ名 <span className="text-xs text-rose-700">必須</span></span>
          <Input aria-label="標準デッキ名" name="name" required pattern=".*\S.*" title="空白以外の文字を入力してください。" placeholder="例：ミルティオナイトメア" />
        </FieldLabel>
        <FieldLabel>
          <span>表示順 <span className="text-xs font-normal text-muted">小さい順</span></span>
          <Input aria-label="表示順" name="sort_order" type="number" defaultValue={0} />
        </FieldLabel>
      </div>
      <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
          <input className="size-5 shrink-0 accent-emerald-700" name="is_active" type="checkbox" defaultChecked />
          有効にして戦績入力の選択肢に表示する
        </label>
        <SubmitButton className="min-h-11 shrink-0" pendingLabel="追加中..." type="submit">
          <Plus aria-hidden="true" size={17} />標準デッキを追加
        </SubmitButton>
      </div>
    </form>
  );
}
