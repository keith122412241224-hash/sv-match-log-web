"use client";

import { useId, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { FieldLabel, Input } from "@/components/Field";
import { SubmitButton } from "@/components/SubmitButton";
import { readMatchInputWindow } from "@/lib/environment-input";

export function CreateEnvironmentForm() {
  const [windowError, setWindowError] = useState("");
  const errorId = useId();

  function validateWindow(event: FormEvent<HTMLFormElement>) {
    const form = new FormData(event.currentTarget);
    try {
      readMatchInputWindow(String(form.get("match_input_start_at") ?? ""), String(form.get("match_input_end_at") ?? ""));
    } catch (error) {
      event.preventDefault();
      setWindowError(error instanceof Error ? error.message : "入力期間を確認してください。");
      const endInput = event.currentTarget.elements.namedItem("match_input_end_at");
      if (endInput instanceof HTMLInputElement) endInput.focus();
    }
  }

  return (
    <form action="/admin/environments" method="post" onSubmit={validateWindow} className="grid gap-4">
      <input type="hidden" name="operation" value="create" />
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_13rem]">
        <FieldLabel>
          <span>環境名 <span className="text-xs text-rose-700">必須</span></span>
          <Input aria-label="環境名" name="name" required pattern=".*\S.*" title="空白以外の文字を入力してください。" placeholder="例：能力調整後" />
        </FieldLabel>
        <FieldLabel>
          <span>開始日 <span className="text-xs font-normal text-muted">任意</span></span>
          <Input aria-label="開始日" name="start_date" type="date" />
        </FieldLabel>
      </div>
      <fieldset className="rounded-md border border-slate-200 bg-slate-50 px-3 pb-3">
        <legend className="px-1 text-sm font-bold text-ink">戦績入力の受付</legend>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
          <input className="size-5 accent-emerald-700" type="checkbox" name="allow_match_input" defaultChecked />
          戦績入力を許可する
        </label>
        <p className="mb-3 text-xs leading-5 text-muted">受付期間は任意です。許可したまま日時を空欄にすると、環境の開始日にかかわらず追加直後から期限なしで入力できます。</p>
        <div className="grid gap-3 lg:grid-cols-2" onChange={() => setWindowError("")}>
          <FieldLabel>入力開始日時（日本時間）
            <Input name="match_input_start_at" type="datetime-local" step="0.001" />
          </FieldLabel>
          <FieldLabel>入力終了日時（日本時間）
            <Input name="match_input_end_at" type="datetime-local" step="0.001" aria-invalid={!!windowError}
              aria-describedby={windowError ? errorId : undefined} />
          </FieldLabel>
        </div>
        {windowError && <p role="alert" id={errorId} className="mt-2 text-sm font-semibold text-rose-700">{windowError}</p>}
      </fieldset>
      <div className="grid items-end gap-3 lg:grid-cols-2">
        <FieldLabel>
          <span>環境データ集計終了日時（日本時間） <span className="text-xs font-normal text-muted">任意</span></span>
          <Input aria-label="環境データ集計終了日時（日本時間）" name="dashboard_end_at" type="datetime-local" step="0.001" />
        </FieldLabel>
        <p className="text-xs leading-5 text-muted">設定した日時の直前までの戦績を集計します。空欄の場合は現在の集計基準時刻までです。入力受付には影響しません。</p>
      </div>
      <SubmitButton className="min-h-11 sm:justify-self-end" pendingLabel="追加中..." type="submit">
        <Plus aria-hidden="true" size={17} />環境を追加
      </SubmitButton>
    </form>
  );
}
