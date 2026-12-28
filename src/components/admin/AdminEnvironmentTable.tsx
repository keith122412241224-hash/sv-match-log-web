"use client";

import { deleteEnvironment } from "@/app/admin/actions";
import { FieldLabel, Input } from "@/components/Field";
import { BatchEditor, BatchFooter, BatchSummary, useBatchUpdate } from "./BatchUpdate";
import { SubmitButton } from "@/components/SubmitButton";
import { environmentInputStatus, isEnvironmentInputEnabled, isoToJstInput } from "@/lib/environment-input";
import type { Environment } from "@/types/database";

function inputPeriod(environment: Environment) {
  const start = isoToJstInput(environment.match_input_start_at).replace("T", " ");
  const end = isoToJstInput(environment.match_input_end_at).replace("T", " ");
  if (!start && !end) return "入力期間の指定なし";
  return `入力期間 ${start || "指定なし"} ～ ${end || "指定なし"}（JST）`;
}

export function AdminEnvironmentTable({ environments, serverNow }: { environments: Environment[]; serverNow: number }) {
  const batch = useBatchUpdate("environment", environments);
  if (batch.records.length === 0) {
    return <p className="rounded-md border border-slate-200 bg-white p-4 text-sm text-muted">環境がありません。</p>;
  }

  return (
    <form action="/admin/environments" method="post" onSubmit={batch.submit} onChange={batch.changed} noValidate aria-busy={batch.pending} className="grid min-w-0 gap-3">
      <BatchSummary batch={batch} kind="environment" />
      <input type="hidden" name="operation" value="update" />
      <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        {batch.records.map((environment) => {
          const { id } = environment;
          const current = batch.preview(environment);
          const enabled = isEnvironmentInputEnabled(current, serverNow);
          const state = enabled ? "入力受付中" : !current.allow_match_input ? "手動停止中"
            : current.match_input_end_at && serverNow >= Date.parse(current.match_input_end_at) ? "受付終了" : "開始予定";
          return (
            <BatchEditor key={id} {...batch.editor(id)} name={current.name} positive={enabled} state={state}
              details={<span className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                <span>開始日 {current.start_date || "未設定"}</span>
                <span>{inputPeriod(current)}</span>
                {current.dashboard_end_at && <span>集計終了 {isoToJstInput(current.dashboard_end_at).replace("T", " ")}（JST）</span>}
              </span>}>
              <input type="hidden" name={`baseline_${id}`} value={batch.baseline(environment)} />
              <input name="environment_ids" type="hidden" value={id} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
                <FieldLabel>
                  環境名
                  <Input name={`name_${id}`} defaultValue={environment.name} required />
                </FieldLabel>
                <FieldLabel>
                  開始日
                  <Input name={`start_date_${id}`} type="date" defaultValue={environment.start_date ?? ""} />
                </FieldLabel>
                <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-ink">
                  <input className="size-4 accent-emerald-700" defaultChecked={environment.allow_match_input}
                    name={`allow_match_input_${id}`} type="checkbox" />
                  戦績入力を許可する
                </label>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <FieldLabel>入力開始日時（日本時間）
                  <Input type="datetime-local" step="0.001" name={`match_input_start_at_${id}`} defaultValue={isoToJstInput(environment.match_input_start_at)} />
                </FieldLabel>
                <FieldLabel>入力終了日時（日本時間）
                  <Input type="datetime-local" step="0.001" name={`match_input_end_at_${id}`} defaultValue={isoToJstInput(environment.match_input_end_at)} />
                </FieldLabel>
              </div>
              <p className="mt-2 text-xs leading-5 text-muted">空欄は制限なし。開始時刻から入力でき、終了時刻から入力できなくなります。許可を外して保存すると即時停止します。</p>
              {batch.status(id)?.status !== "success" && <p className="mt-1 text-sm font-semibold">編集開始時の状態　{environmentInputStatus(environment, serverNow)}</p>}
              <div className="mt-4 border-t border-slate-200 pt-4">
                <div className="max-w-md">
                  <FieldLabel>環境データ集計終了日時（日本時間）
                    <Input type="datetime-local" step="0.001" name={`dashboard_end_at_${id}`} defaultValue={isoToJstInput(environment.dashboard_end_at)} />
                  </FieldLabel>
                </div>
                <p className="mt-2 text-xs leading-5 text-muted">設定した日時の直前まで集計します。空欄・未来日時は現在の集計基準時刻まで。戦績の入力受付には影響しません。</p>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
                <p className="text-xs text-muted">戦績に使われている環境は削除できません。</p>
                <SubmitButton variant="secondary" className="min-h-11 border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                  data-batch-delete formAction={deleteEnvironment.bind(null, id)} formNoValidate
                  onClick={event => {
                    const warning = batch.unsaved ? "\nこの画面の未保存の変更は失われます。" : "";
                    if (!window.confirm(`「${environment.name}」を削除しますか？\nこの環境を使った戦績がある場合は削除できません。${warning}`)) event.preventDefault();
                  }}
                  pendingLabel="削除中..." type="submit">この環境を削除</SubmitButton>
              </div>
            </BatchEditor>
          );
        })}
      </div>
      <BatchFooter batch={batch} />
    </form>
  );
}
