"use client";
import { CardText } from "@/components/cards/CardText";
import { useRef, useState } from "react";
import { ReportArticle } from "@/components/environment/ReportArticle";
import { jst } from "@/lib/environment-review/publication";
import type { ReportCopy, ReportEditor, ReportEntry } from "@/lib/environment-report";

const fields = [
  ["title","タイトル",120],["summary","概要",300],["overview","総評",6000],["highlights","注目点（任意）",3000],
] as const;
const actions: Record<string,string> = {create:"下書き作成", save:"下書き保存", publish:"公開承認", stop:"公開停止", source_stop:"元版の公開停止"};
const button = "min-h-11 rounded-md border px-3 font-bold disabled:opacity-50";
const api = "/admin/environment-review/api";

export function ReportWorkspace({ environment, edition, initial }: { environment: string; edition: string | null; initial: ReportEntry[] }) {
  const [entries,setEntries] = useState(initial);
  const [report,setReport] = useState<ReportEditor | null>(null);
  const [copy,setCopy] = useState<ReportCopy | null>(null);
  const [preview,setPreview] = useState(false);
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const lock = useRef(false);
  const dirty = !!copy && fields.some(([key])=>copy[key]!==report?.draft[key]);

  async function act(operation: "create"|"read"|"save"|"publish"|"stop", selected: string | null) {
    if (!selected || lock.current) return;
    if (dirty && (operation==="create" || operation==="read") && !window.confirm("未保存の文章を破棄して開きますか？")) return;
    const approval = operation==="publish" || operation==="stop";
    if (approval && (!report || !window.confirm(report.draft.title+"（改訂 "+report.revision+"）を"+
      (operation==="publish" ? "一般公開しますか？ 本文とグラフを誰でも閲覧できます。" : "公開停止しますか？ 一覧・個別URL・サイトマップから取り下げます。")))) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = operation==="read"
        ? await fetch(api+"?"+new URLSearchParams({resource:"reports",environment,edition:selected}),{cache:"no-store"})
        : await fetch(api,{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
            body:JSON.stringify({action:"report",operation,environment,edition:selected,revision:report?.revision,
              text:operation==="save" ? copy : undefined, confirmed:approval})});
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "レポートを取得できませんでした。");
      const value: ReportEditor = body;
      setReport(value); setCopy(value.draft); setPreview(false);
      const item = {edition:value.edition,slug:value.slug,title:value.draft.title,active:value.active,revoked:value.revoked};
      setEntries(previous=>[item,...previous.filter(r=>r.edition!==item.edition)]);
      setMessage(operation==="save" ? "下書きを保存しました。" : operation==="publish" ? "公開しました。" : operation==="stop" ? "公開を停止しました。" : "");
    } catch(error) { setMessage(error instanceof Error ? error.message : "操作に失敗しました。"); }
    finally {lock.current=false; setBusy(false);}
  }

  return <section className="grid min-w-0 gap-4 rounded-md border bg-white p-4 sm:p-6">
    <h2 className="text-xl font-bold">環境レポートの管理</h2>
    <button className={button+" w-fit"} disabled={!edition||busy} onClick={()=>act("create",edition)}>承認済み公開版から下書きを開く</button>
    {!edition && <p className="text-sm">この環境に承認済みの公開版はありません。</p>}
    <h3 className="font-bold">この環境のレポート</h3>
    {!entries.length && <p className="text-sm text-muted">レポートはまだありません。</p>}
    <ul>{entries.map(item=><li key={item.edition}><button className="min-h-11 break-words text-left underline" disabled={busy}
      onClick={()=>act("read",item.edition)}>{item.title} ／ {item.revoked ? "元版停止" : item.active ? "公開中" : "非公開"}</button></li>)}</ul>
    {report && copy && <>
      <p className="break-all text-sm">記事URL　<code>/reports/{report.slug}</code></p>
      <p className="break-words text-sm text-muted">元の確定版 {report.run} ／ 確定 {jst(report.sourceAt)} JST ／ 改訂 {report.revision}</p>
      <details><summary className="cursor-pointer font-bold">記事作成の根拠</summary>
        <p className="mt-2 whitespace-pre-line">{report.sourceOverview || "元版の総評はありません。"}</p>
        <p className="text-sm text-muted">数値とTier表は下のプレビューで確認できます。</p></details>
      <fieldset disabled={busy||report.revoked} className="grid min-w-0 gap-3">{fields.map(([key,label,max])=>
        <div key={key} className="grid gap-1 text-sm"><label htmlFor={"report-"+key} className="font-bold">{label}</label>
          <textarea id={"report-"+key} maxLength={max} rows={key==="title"?1:key==="overview"?6:3} value={copy[key]}
            className="w-full min-w-0 rounded border bg-white p-2 font-normal text-ink"
            onChange={e=>{setCopy({...copy,[key]:e.target.value});setPreview(false);}}/></div>)}</fieldset>
      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={busy||report.revoked||!dirty} onClick={()=>act("save",report.edition)}>下書き保存</button>
        <button className={button} disabled={busy} onClick={()=>setPreview(true)}>プレビュー</button>
        <button className={button} disabled={busy||report.revoked||dirty||!preview||!copy.overview.trim()||!copy.summary.trim()}
          onClick={()=>act("publish",report.edition)}>確認して一般公開</button>
        {report.active && <button className={button} disabled={busy||dirty} onClick={()=>act("stop",report.edition)}>レポートを公開停止</button>}
      </div>
      {preview && <section aria-label="記事プレビュー" className="grid gap-4 border-t pt-4">
        <h3 className="break-words text-2xl font-bold"><CardText>{copy.title}</CardText></h3><p className="break-words"><CardText>{copy.summary}</CardText></p>
        <ReportArticle copy={copy} facts={report.facts} publishedAt={report.publishedAt}/></section>}
      <details><summary className="cursor-pointer">変更履歴</summary><ol>{report.history.map(h=><li key={h.revision}>
        改訂 {h.revision} ／ {actions[h.action]} ／ {jst(h.at)} JST</li>)}</ol></details>
    </>}
    <p role="status" className="text-sm">{message}</p>
  </section>;
}
