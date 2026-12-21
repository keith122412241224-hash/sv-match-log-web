"use client";

import { CardText } from "@/components/cards/CardText";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Heading2, ImagePlus, ChartColumn, Pilcrow, Trash2, Video } from "lucide-react";
import { EditorialBody } from "@/components/environment/EditorialBody";
import type { PublishedReport } from "@/lib/environment-report";
import {
  articleImageUrl, youtubeId, type ArticleContent, type ArticleBlock, type ArticleEditor, type ArticleEntry,
} from "@/lib/editorial-article";

const controls = [
  ["text", "本文", Pilcrow], ["heading", "見出し", Heading2], ["image", "画像", ImagePlus],
  ["youtube", "YouTube", Video], ["stats", "集計・Tier表", ChartColumn],
] as const;
const chartLabels = { encounters: "遭遇率 TOP5", wins: "勝率 TOP5", tier: "Tier表" };
const empty: ArticleContent = { title: "", summary: "", cover: null, blocks: [] };
const card = "min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5";
const input = "min-h-11 w-full rounded-md border border-slate-300 bg-white p-2 text-base font-normal text-ink";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50";
const primary = "min-h-11 rounded-md bg-ink px-4 text-sm font-bold text-white hover:bg-slate-700 disabled:opacity-50";
const small = "inline-grid min-h-11 min-w-11 place-items-center rounded-md hover:bg-slate-100 disabled:opacity-30";
const maxBlocks = 80;
const maxSources = 6;
const api = "/admin/editorial/api";

async function request<T>(payload: object): Promise<T> {
  const init = payload instanceof FormData ? { body: payload } :
    { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) };
  const response = await fetch(api, { method: "POST", cache: "no-store", ...init });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.data) throw new Error(result?.error || "通信に失敗しました。一覧から保存状態を確認してください。");
  return result.data;
}

function formContent(draft: ArticleContent): ArticleContent {
  return { ...draft, blocks: draft.blocks.map(b =>
    b.type === "youtube" ? { ...b, id: "https://youtu.be/" + b.id } : b) };
}

function ImagePicker({ label, id, upload }: {
  label: string; id: string | null; upload: (file: File) => void;
}) {
  return <div className="flex flex-wrap items-center gap-3">
    {id && <Image unoptimized src={articleImageUrl(id, true)} alt={label + "の確認"} width={240} height={135}
      className="max-h-40 w-auto max-w-full rounded-md bg-slate-50 object-contain" />}
    <div className="grid gap-1">
      <label className={button + " relative w-fit focus-within:ring-2 focus-within:ring-blue-600"}>
        <ImagePlus size={18} aria-hidden />{id ? "画像を変更" : "画像を選択"}
        <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={label + "のファイル"}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0" onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) upload(file);
          }} />
      </label>
      <span className="text-xs text-muted">PNG・JPEG・WebP（4MBまで）</span>
    </div>
  </div>;
}

function BlockFields({ block, position, sources, update, upload }: {
  block: ArticleBlock; position: number; sources: PublishedReport[];
  update: (next: ArticleBlock) => void; upload: (file: File) => void;
}) {
  switch (block.type) {
    case "heading":
      return <input aria-label={position + " 見出し"} className={input} maxLength={140} placeholder="見出しを入力"
        value={block.text} onChange={e => update({ ...block, text: e.target.value })} />;
    case "text":
      return <textarea aria-label={position + " 本文"} className={input + " leading-7"} maxLength={6000} rows={5}
        placeholder="本文を入力。改行はそのまま表示されます。" value={block.text} onChange={e => update({ ...block, text: e.target.value })} />;
    case "image":
      return <>
        <ImagePicker label={position + " 画像"} id={block.id} upload={upload} />
        <label className="grid gap-1 text-sm font-semibold">画像の説明（画像の下に表示・任意）
          <input className={input} placeholder="画像の内容を短く説明" maxLength={180} value={block.alt}
            onChange={e => update({ ...block, alt: e.target.value })} />
        </label>
      </>;
    case "youtube":
      return <label className="grid gap-1 text-sm font-semibold">YouTubeのURL
        <input type="url" className={input} maxLength={2048} placeholder="https://youtu.be/…" value={block.id}
          onChange={e => update({ ...block, id: e.target.value })} />
        {block.id && !youtubeId(block.id) && <span className="text-red-700">動画の共有URLを確認してください。</span>}
      </label>;
    case "stats": {
      const source = sources.find(s => s.slug === block.slug);
      return <>
        <label className="grid gap-1 text-sm font-semibold">引用する公開レポート
          <select className={input} value={block.slug} onChange={e => update({ ...block, slug: e.target.value })}>
            {!source && <option value={block.slug} disabled>公開中のレポートを選択してください</option>}
            {sources.map(s => <option key={s.slug} value={s.slug}>{s.title}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">表示する集計
          <select className={input} value={block.kind} onChange={e => update({ ...block, kind: e.target.value as keyof typeof chartLabels })}>
            {Object.entries(chartLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {!source?.facts[block.kind === "tier" ? "tiers" : block.kind].length &&
          <p className="text-sm text-red-700">この集計は表示できません。出典または集計の種類を変更してください。</p>}
      </>;
    }
  }
}

export function EditorialWorkspace({ sources }: { sources: PublishedReport[] }) {
  const [entries, setEntries] = useState<ArticleEntry[]>([]);
  const [saved, setSaved] = useState<ArticleEditor | null>(null);
  const [draft, setDraft] = useState<ArticleContent>(empty);
  const [preview, setPreview] = useState<ArticleContent | null>(null);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);
  const start = useRef<HTMLDivElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved ? formContent(saved.draft) : empty);
  const missingSource = draft.blocks.some(b => b.type === "stats" &&
    !sources.find(s => s.slug === b.slug)?.facts[b.kind === "tier" ? "tiers" : b.kind].length);
  const publishable = !!saved && !dirty && !!preview && !missingSource &&
    !!draft.summary.trim() && draft.blocks.some(b => b.type !== "heading");

  useEffect(() => {
    let active = true;
    request<ArticleEntry[]>({ action: "list" }).then(rows => { if (active) setEntries(rows); })
      .catch(() => { if (active) setError("一覧を取得できませんでした。画面を再読み込みしてください。"); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!dirty && !lock.current) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = true; }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);
  useEffect(() => { if (error) alert.current?.focus(); }, [error]);

  function edit(patch: Partial<ArticleContent>) {
    setDraft({ ...draft, ...patch });
    setPreview(null); setError(""); setNotice("");
  }
  function replace(index: number, block: ArticleBlock) {
    const blocks = draft.blocks.slice(); blocks[index] = block; edit({ blocks });
  }
  function insert(index: number, type: ArticleBlock["type"]) {
    if (draft.blocks.length >= maxBlocks) return;
    let block: ArticleBlock;
    switch (type) {
      case "heading": case "text": block = { type, text: "" }; break;
      case "image": block = { type, id: "", alt: "" }; break;
      case "youtube": block = { type, id: "" }; break;
      case "stats": block = { type, slug: sources[0]?.slug ?? "", kind: "encounters" }; break;
    }
    const blocks = draft.blocks.slice(); blocks.splice(index, 0, block); edit({ blocks });
  }
  function move(index: number, delta: number) {
    const blocks = draft.blocks.slice();
    const [block] = blocks.splice(index, 1);
    blocks.splice(index + delta, 0, block);
    edit({ blocks });
  }
  function remove(index: number) {
    if (window.confirm((index + 1) + "番目のブロックを削除しますか？")) {
      edit({ blocks: draft.blocks.filter((_, i) => i !== index) });
    }
  }

  async function run(task: () => Promise<void>) {
    if (busy || lock.current) return;
    lock.current = true;
    setBusy(true); setNotice(""); setError("");
    try { await task(); }
    catch (e) { setError(e instanceof Error ? e.message : "操作に失敗しました。"); }
    finally { lock.current = false; setBusy(false); }
  }

  function upload(file: File, index?: number) {
    void run(async () => {
      if (file.size > 4 * 1024 * 1024) throw new Error("4MB以下の画像を選んでください。");
      const payload = new FormData();
      payload.append("image", file);
      const id = await request<string>(payload);
      if (index === undefined) edit({ cover: id });
      else {
        const block = draft.blocks[index];
        if (block.type === "image") replace(index, { ...block, id });
      }
    });
  }

  function load(article: ArticleEditor | null) {
    setSaved(article); setDraft(article ? formContent(article.draft) : empty);
    setPreview(null); setError(""); setNotice("");
    if (article) {
      const { slug, revision, active } = article;
      setEntries(rows => [{ slug, revision, active, title: article.draft.title }, ...rows.filter(r => r.slug !== slug)]);
    }
    start.current?.scrollIntoView({ block: "start" });
  }
  function open(slug?: string) {
    if (dirty && !window.confirm("保存していない変更を破棄しますか？")) return;
    if (!slug) { load(null); return; }
    void run(async () => load(await request<ArticleEditor>({ action: "read", slug })));
  }

  function prepare(action: "save" | "preview") {
    void run(async () => {
      if (!draft.title.trim()) throw new Error("タイトルを入力してください。");
      const used = new Set<string>();
      const blocks = draft.blocks.map((b, i) => {
        const prefix = (i + 1) + "番目のブロック";
        if (b.type === "youtube") {
          const id = youtubeId(b.id.trim());
          if (!id) throw new Error(prefix + "にYouTubeの動画URLを入力してください。");
          return { ...b, id };
        }
        if (b.type === "stats") {
          used.add(b.slug);
          if (used.size > maxSources) throw new Error("引用できるレポートは6件までです。");
        }
        if ((b.type === "image" && !b.id) || ("text" in b && !b.text.trim())) {
          throw new Error(prefix + "が空です。内容を追加するか、削除してください。");
        }
        return b;
      });
      const content = { ...draft, blocks };
      if (action === "preview") {
        setPreview(content);
        start.current?.scrollIntoView({ block: "start" });
      } else {
        load(await request<ArticleEditor>({ action, slug: saved?.slug, revision: saved?.revision, content }));
        setNotice("下書きを保存しました。");
      }
    });
  }

  function confirm(action: "publish" | "stop") {
    if (!saved || !preview || dirty || (action === "publish" ? !publishable : !saved.active)) return;
    const operation = action === "stop" ? "の公開を停止しますか？ 公開中のページが閲覧できなくなります。" :
      saved.active ? "の公開中の内容をこの下書きで置き換えますか？" : "を一般公開しますか？ 本文と画像を誰でも閲覧できます。";
    if (!window.confirm(saved.draft.title + "（改訂 " + saved.revision + "）" + operation + "\n/reports/" + saved.slug)) return;
    void run(async () => {
      load(await request<ArticleEditor>({ action, slug: saved.slug, revision: saved.revision, confirmed: true }));
      setNotice(action === "stop" ? "公開を停止しました。" : "公開しました。");
    });
  }

  function insertion(index: number) {
    return <select value="" className="min-h-11 max-w-full rounded-md border bg-white px-2 text-sm font-semibold"
      aria-label={index ? index + "番目の後に追加" : "先頭に追加"} disabled={draft.blocks.length >= maxBlocks}
      onChange={e => insert(index, e.target.value as ArticleBlock["type"])}>
      <option value="" disabled>{index ? "＋ 後に追加" : "＋ 先頭に追加"}</option>
      {controls.map(([type, label]) => <option key={type} value={type}
        disabled={type === "stats" && !sources.length}>{label}</option>)}
    </select>;
  }

  return <section aria-label="自由記事の編集" className="grid min-w-0 gap-4">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={button} disabled={busy} onClick={() => open()}>新規作成</button>
      <select aria-label="保存済みの記事を開く" className={input + " flex-1 basis-52"} disabled={busy || !entries.length}
        value="" onChange={e => open(e.target.value)}>
        <option value="" disabled>{entries.length ? "保存済みの記事を開く" : busy ? "読み込み中…" : "保存済みの記事はありません"}</option>
        {entries.map(e => <option key={e.slug} value={e.slug}>{e.active ? "公開中" : "非公開"} ／ {e.title}（改訂 {e.revision}）</option>)}
      </select>
    </div>

    <div ref={start} className="grid scroll-mt-4 gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <h2 className="mr-auto text-xl font-bold">{preview ? "プレビュー" : saved ? "記事を編集" : "新しい記事"}</h2>
        {saved && <span>改訂 {saved.revision}</span>}
        {saved?.active ? <a className="font-semibold text-emerald-800 underline" href={"/reports/" + saved.slug}
          target="_blank" rel="noopener noreferrer">公開中の記事を開く</a> : <span className="text-muted">非公開</span>}
        {dirty && <span className="rounded-md bg-amber-50 px-2 py-1 font-semibold text-amber-900">未保存</span>}
      </div>
      {saved && <p className="break-all text-xs text-muted">記事URL　/reports/{saved.slug}</p>}
      <p role="status" className="text-sm font-semibold text-emerald-800">{busy ? "処理中…" : notice}</p>
      {error && <p ref={alert} role="alert" tabIndex={-1} className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </div>

    {preview ? <div className="grid gap-4">
      <button className={button + " w-fit"} disabled={busy} onClick={() => setPreview(null)}>編集に戻る</button>
      <section aria-label="記事プレビュー" className={card + " mx-auto grid w-full max-w-4xl gap-5 break-words"}>
        <h3 className="text-2xl font-black sm:text-3xl"><CardText>{preview.title}</CardText></h3>
        <p className="whitespace-pre-line text-sm leading-7 text-muted"><CardText>{preview.summary}</CardText></p>
        <EditorialBody content={{ ...preview, slug: saved?.slug }} sources={sources} preview />
      </section>
      <div className="grid gap-2">
        {!publishable && <p className="text-sm text-muted">{missingSource
          ? "表示できない集計があります。引用元か集計の種類を変更するか、該当ブロックを削除してください。"
          : dirty || !saved
          ? "一般公開するには下書きを保存し、保存した内容を再度プレビューしてください。"
          : "一般公開には概要と、見出し以外のブロックが1つ以上必要です。"}</p>}
        <div className="flex flex-wrap gap-2">
          <button className={button} disabled={busy} onClick={() => setPreview(null)}>編集に戻る</button>
          {dirty && <button className={button} disabled={busy} onClick={() => prepare("save")}>下書き保存</button>}
          <button className={primary} disabled={busy || !publishable} onClick={() => confirm("publish")}>
            {saved?.active ? "確認して公開内容を更新" : "確認して一般公開"}
          </button>
          {saved?.active && <button className={button + " text-red-700 sm:ml-auto"} disabled={busy || dirty}
            onClick={() => confirm("stop")}>公開を停止</button>}
        </div>
      </div>
    </div> : <fieldset className="grid min-w-0 gap-4" disabled={busy}>
      <div className={card + " grid gap-4"}>
        <label className="grid gap-1 text-sm font-bold">タイトル
          <input className={input + " font-semibold"} value={draft.title} maxLength={120}
            onChange={e => edit({ title: e.target.value })} placeholder="記事のタイトル" />
        </label>
        <label className="grid gap-1 text-sm font-bold">概要
          <textarea className={input} value={draft.summary} rows={3} maxLength={300}
            onChange={e => edit({ summary: e.target.value })} placeholder="一覧に表示する紹介文（300字以内）" />
        </label>
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">サムネイル（任意）</h3>
            {draft.cover && <button className="min-h-11 text-sm text-red-700 underline" onClick={() => edit({ cover: null })}>サムネイルを外す</button>}
          </div>
          <ImagePicker label="サムネイル" id={draft.cover} upload={file => upload(file)} />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold">記事の内容 <span className="text-sm font-normal text-muted">{draft.blocks.length} / {maxBlocks}</span></h3>
        {!!draft.blocks.length && insertion(0)}
      </div>
      {draft.blocks.map((block, i) => {
        const pos = i + 1;
        const title = controls.find(([type]) => type === block.type)?.[1];
        return <section key={i} className={card + " grid gap-3"} aria-label={pos + " " + title}>
          <div className="flex items-center justify-between gap-1">
            <h4 className="font-bold"><span className="mr-2 text-muted">{pos}</span>{title}</h4>
            <div className="flex shrink-0">
              <button className={small} aria-label={pos + "番目を上へ"} disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={18} /></button>
              <button className={small} aria-label={pos + "番目を下へ"} disabled={pos === draft.blocks.length} onClick={() => move(i, 1)}><ArrowDown size={18} /></button>
              <button className={small + " text-red-700"} aria-label={pos + "番目を削除"} onClick={() => remove(i)}><Trash2 size={17} /></button>
            </div>
          </div>
          <BlockFields block={block} position={pos} update={next => replace(i, next)}
            upload={file => upload(file, i)} sources={sources} />
          {pos < draft.blocks.length && <div className="justify-self-end">{insertion(pos)}</div>}
        </section>;
      })}
      <div className="grid gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 sm:p-4">
        <div className="flex flex-wrap gap-2">
          {controls.map(([type, label, Icon]) =>
            <button className={button} key={type} disabled={draft.blocks.length >= maxBlocks || (type === "stats" && !sources.length)}
              onClick={() => insert(draft.blocks.length, type)}><Icon size={17} aria-hidden />{label}を追加</button>)}
        </div>
        <p className="text-sm text-muted">{sources.length ? "集計やTier表は、必要なときだけ公開済みのレポートから引用できます。" : "引用できる公開済みの集計はありません。文章・画像・動画のみでも作成できます。"}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className={primary} disabled={!dirty || !draft.title.trim()} onClick={() => prepare("save")}>下書き保存</button>
        <button className={button} disabled={!draft.title.trim()} onClick={() => prepare("preview")}>プレビュー</button>
        <p className="text-sm text-muted">公開・停止は保存した記事のプレビューから行えます。</p>
      </div>
    </fieldset>}
  </section>;
}
