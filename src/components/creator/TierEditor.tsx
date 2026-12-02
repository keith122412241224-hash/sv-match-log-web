"use client";
import { AdminPageLayout } from "@/components/AppHeader";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUnsavedChanges } from "./useUnsavedChanges";
import { newTierDocument, placeImage, parseTierDocument, type CreatorImage, type ImageDrag, type TierDocument, type TierRow, type TierWork } from "@/lib/creator/model";
import { ImageLibrary, type UploadPreview } from "./ImageLibrary";
import { TierCanvas } from "./TierCanvas";
import { saveTierPng } from "@/lib/creator/png";
import { prepareCreatorUpload } from "@/lib/creator/upload";
import { creatorRead, mergeCreatorImages, type CreatorPage, type ImagePage, type TierSummary, type TierSelection } from "@/lib/creator/pagination";
import { CreatorPager, useCreatorPage } from "./CreatorPager";
import styles from "./Creator.module.css";

type Data = { imagePage: ImagePage; workPage: CreatorPage<TierSummary>; decks: { id: string; name: string }[]; selection: TierSelection | null };
export function TierEditor({ initial, initialDocument, libraryOnly = false }: { initial: Data; initialDocument: TierDocument; libraryOnly?: boolean }) {
  const router = useRouter();
  const initialWork = initial.selection?.work ?? null;
  const imageList = useCreatorPage<CreatorImage, ImagePage>("images", initial.imagePage);
  const workList = useCreatorPage<TierSummary, CreatorPage<TierSummary>>("works", initial.workPage);
  const [references, setReferences] = useState(initial.selection?.images ?? []);
  const [correlationId, setCorrelationId] = useState(initial.selection?.correlationId ?? null);
  const data = { images: mergeCreatorImages(references, imageList.page.items), decks: initial.decks };
  const [doc, setDoc] = useState(initialWork?.document ?? initialDocument);
  const [current, setCurrent] = useState<TierWork | null>(initialWork);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const [selected, setSelected] = useState<ImageDrag | null>(null);
  const [transparent, setTransparent] = useState(false);
  const [activeRow,setActiveRow] = useState(doc.rows[0]?.id ?? "");
  const [pending,setPending] = useState<UploadPreview[]>([]);
  const urls = useRef(new Set<string>());
  useEffect(()=>{const activeUrls=urls.current;return ()=>{activeUrls.forEach(url=>URL.revokeObjectURL(url));};},[]);
  const row = doc.rows.find(r=>r.id===activeRow) ?? doc.rows[0];
  const rowIndex = doc.rows.indexOf(row);
  const selectedRow = doc.rows.find(r=>r.id===selected?.rowId);
  const preview = useRef<HTMLDivElement>(null);
  const confirmLeave = useUnsavedChanges(dirty);
  const hasCorrelation = (tierId: string) => tierId === current?.id ? !!correlationId : !!workList.page.items.find(w => w.id === tierId)?.correlationId;
  function openCorrelation(work: Pick<TierWork, "id" | "revision">) {
    if (!confirmLeave()) return;
    void run(async () => {
      const latest = await creatorRead<TierSelection>("work", work.id);
      if (!latest.correlationId) await request({ action: "create-correlation", tierId: work.id, tierRevision: latest.work.revision });
      setDirty(false);
      router.push(`/admin/creator/tier/${work.id}/correlation`);
    });
  }
  const edit = (next: TierDocument) => {
    const ids = new Set(next.rows.flatMap(r => r.imageIds));
    setReferences(data.images.filter(i => ids.has(i.id)));
    setDoc(next); setDirty(true);
  };
  function updateImage(image: CreatorImage) {
    setReferences(old => old.map(i => i.id === image.id ? image : i));
    imageList.setPage(old => ({ ...old, items: old.items.map(i => i.id === image.id ? image : i) }));
  }
  async function request(body: Record<string, unknown> | FormData) {
    const response = await fetch("/admin/creator/api", { method: "POST", ...(body instanceof FormData ? { body } : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || "処理に失敗しました。");
    return result;
  }
  async function run(task: () => Promise<void>) {
    if (operation.current) return;
    operation.current = true; setBusy(true); setNotice(null);
    try { await task(); }
    catch (error) { setNotice({ error: true, text: error instanceof Error ? error.message : "処理に失敗しました。" }); }
    finally { operation.current = false; setBusy(false); }
  }
  function mutation(body: Record<string, unknown>, confirmation?: string) {
    if (body.action === "delete-image" && doc.rows.some(r => r.imageIds.includes(String(body.id)))) { setNotice({ error: true, text: "編集中のTier表で使用中です。先にTierから取り除いてください。" }); return; }
    if (confirmation && !window.confirm(confirmation)) return;
    void run(async () => {
      const result = await request(body);
      if (result.image) updateImage(result.image);
      if (body.action === "delete-image") {
        imageList.setPage(old => ({ ...old, items: old.items.filter(i => i.id !== body.id) }));
        setSelected(null);
      }
      if (body.action === "delete-work") workList.setPage(old => ({ ...old, items: old.items.filter(w => w.id !== body.id) }));
      if (body.action === "delete-work" && current?.id === body.id) { setCurrent(null); setCorrelationId(null); setDirty(true); }
      setNotice({ error: false, text: result.warning ?? "変更を保存しました。" });
    });
  }
  function upload(files: File[], image?: CreatorImage) {
    void run(async () => {
      const jobs=files.map(file=>({file,id:crypto.randomUUID()}));
      setPending(jobs.map(j=>({id:j.id,name:j.file.name})));
      let cursor=0, count=0;
      const errors:string[]=[], warnings:string[]=[];
      await Promise.all(Array.from({length:Math.min(image?1:3,jobs.length)},async()=>{
        while(cursor<jobs.length) {
          const {file,id}=jobs[cursor++]; let url:string|undefined;
          try {
            const prepared=await prepareCreatorUpload(file);
            url=URL.createObjectURL(prepared); urls.current.add(url);
            setPending(old=>old.map(p=>p.id===id?{...p,url}:p));
            const form=new FormData();form.set("file",prepared);form.set("name",file.name.slice(0,120));
            if(image){form.set("id",image.id);form.set("revision",String(image.revision));}
            const result=await request(form);
            updateImage(result.image);
            setPending(old=>old.filter(p=>p.id!==id)); count++;
            if(result.warning)warnings.push(result.warning);
          } catch(error) {
            const message=error instanceof Error?error.message:"アップロードに失敗しました。";
            errors.push(file.name+"："+message);
            setPending(old=>old.map(p=>p.id===id?{...p,url:undefined,error:message}:p));
          } finally {if(url){URL.revokeObjectURL(url);urls.current.delete(url);}}
        }
      }));
      if (!image && count) await imageList.load(0);
      setNotice({error:errors.length>0,text:count+"枚の画像を保存しました。"+(errors.length?errors.length+"枚失敗。"+errors.join(" / "):"")+[...new Set(warnings)].join(" ")});
    });
  }
  function setRow(rowId: string, change: Partial<TierRow>) { edit({ ...doc, rows: doc.rows.map(r => r.id === rowId ? { ...r, ...change } : r) }); }
  function moveRow(index: number, offset: number) {
    const rows = [...doc.rows]; const [row] = rows.splice(index, 1); rows.splice(index + offset, 0, row); edit({ ...doc, rows });
  }
  function place(drag: ImageDrag, rowId: string, index: number) {
    if (busy || !data.images.some(image => image.id === drag.imageId)) return;
    const next = placeImage(doc, drag, rowId, index);
    try { parseTierDocument(next); edit(next); setSelected(null); }
    catch (error) { setNotice({ error: true, text: (error as Error).message }); }
  }
  function openWork(work: TierSummary | null) {
    if (dirty && !window.confirm("未保存の変更があります。破棄して切り替えますか？")) return;
    void run(async () => {
      const result = work ? await creatorRead<TierSelection>("work", work.id) : null;
      setCurrent(result?.work ?? null); setDoc(result?.work.document ?? newTierDocument());
      setReferences(result?.images ?? []); setCorrelationId(result?.correlationId ?? null);
      setDirty(false); setSelected(null); setNotice(null);
      window.history.replaceState(null, "", work ? `?work=${work.id}` : "/admin/creator/tier");
    });
  }
  return <AdminPageLayout className={styles.page} canLeave={() => !busy && !operation.current && confirmLeave()}>
    <header className={styles.header}><div><p className={styles.muted}>コンテンツ制作</p><h1>{libraryOnly ? "共通画像ライブラリ" : "Tier表メーカー"}</h1><p className={styles.muted}>{libraryOnly ? "Tier表と相関図で使う画像を追加・管理できます。" : "画像を置いて、名前を整えて、PNG・OBSへ。"}</p></div><div className={styles.toolbar}><Link href="/admin?section=tools" className={styles.button} aria-disabled={busy} onClick={e=>{if(busy||operation.current||!confirmLeave())e.preventDefault();}}>運用ツールへ戻る</Link></div></header>
    {notice && <p role={notice.error ? "alert" : "status"} className={`${styles.notice} ${notice.error ? styles.error : ""}`}>{notice.text}</p>}
    {!libraryOnly && <div className={styles.toolbar} aria-busy={busy}>
      <button disabled={busy} onClick={() => openWork(null)}>新しいTier表</button>
      <button className={styles.primary} disabled={busy} onClick={() => void run(async () => {
        const result = await request({ action: "save", id: current?.id, revision: current?.revision, document: parseTierDocument(doc) });
        setCurrent(result.work); setDirty(false);
        window.history.replaceState(null, "", `?work=${result.work.id}`);
        await workList.load(0);
        setNotice({ error: false, text: "Tier表を保存しました。OBSはページ更新で反映されます。" });
      })}>{busy ? "処理中…" : "Tier表を保存"}</button>
      <button disabled={busy} onClick={() => void run(async () => { const artwork = preview.current?.querySelector<HTMLElement>("[data-tier-artwork]"); if (!artwork) return; await saveTierPng(artwork); setNotice({ error: false, text: "1920×1080 PNGを出力しました。" }); })}>PNG出力</button>
      {current && <a className={styles.button} href={`/admin/obs/tier/${current.id}${transparent ? "?transparent=1" : ""}`} target="_blank" rel="noreferrer">OBS表示を開く</a>}
      {current && <button disabled={busy || dirty} onClick={() => openCorrelation(current)}>{hasCorrelation(current.id) ? "相関図を編集" : "相関図を追加"}</button>}
      {current && hasCorrelation(current.id) && <a className={styles.button} href={`/admin/obs/set/${current.id}${transparent ? "?transparent=1" : ""}`} target="_blank" rel="noreferrer">セットOBS</a>}
      <span className={styles.muted}>{dirty ? "未保存の変更あり" : current ? "保存済み" : "新規作品"}</span>
      {dirty && current && <span className={styles.muted}>相関図へ進む前にTier表を保存してください。</span>}
    </div>}
    <section className={`${styles.panel} ${styles.productionBoard}`} aria-label={libraryOnly ? "共通画像の管理" : "Tier編集"}>
      {!libraryOnly && <><div className={styles.boardHeading}>
      <label>作品タイトル<input value={doc.title} maxLength={120} disabled={busy} onChange={e=>edit({...doc,title:e.target.value})} /></label>
      <div className={styles.toolbar}>
        <label className={styles.check}><input type="checkbox" checked={doc.showTitle} disabled={busy} onChange={e=>edit({...doc,showTitle:e.target.checked})} />タイトルを表示</label>
        <label className={styles.check}><input type="checkbox" checked={transparent} disabled={busy} onChange={e=>setTransparent(e.target.checked)} />PNG・OBSの背景を透明にする</label>
      </div>
      </div>
      <div ref={preview}><TierCanvas document={doc} images={data.images} transparent={transparent} disabled={busy} selected={selected} onSelect={setSelected} onRow={setActiveRow} onName={(id,name)=>setRow(id,{name})} onPlace={place} /></div></>}
      <ImageLibrary images={imageList.page.items} decks={data.decks} busy={busy} pending={pending} onUpload={upload} onMutation={mutation} onSelect={setSelected}
        pagination={<CreatorPager label="画像" index={imageList.index} hasNext={!!imageList.page.nextCursor} busy={busy} loading={imageList.loading} error={imageList.error} onPage={index => void run(async () => { await imageList.load(index); setSelected(null); })} onRetry={() => void run(() => imageList.load(imageList.retryTarget))} />} />
      {!libraryOnly && <><p className={styles.muted}>画像をTierへドラッグ。表全体を画面に合わせて表示しています。PNG・OBSは1920×1080です。</p>
      <div className={styles.toolbar}>
        <label>編集するTier<select aria-label="編集するTier" value={row.id} disabled={busy} onChange={e=>setActiveRow(e.target.value)}>{doc.rows.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label>背景色<input aria-label={(rowIndex+1)+"行目の背景色"} type="color" value={row.color} disabled={busy} onChange={e=>setRow(row.id,{color:e.target.value})} /></label>
        <button aria-label={(rowIndex+1)+"行目を上へ"} disabled={busy||rowIndex===0} onClick={()=>moveRow(rowIndex,-1)}>↑</button>
        <button aria-label={(rowIndex+1)+"行目を下へ"} disabled={busy||rowIndex===doc.rows.length-1} onClick={()=>moveRow(rowIndex,1)}>↓</button>
        <button disabled={busy||doc.rows.length===1} onClick={()=>{if(!row.imageIds.length||window.confirm("このTier行と画像の配置を削除しますか？ライブラリの画像は残ります。"))edit({...doc,rows:doc.rows.filter(r=>r.id!==row.id)});}}>行を削除</button>
        <button disabled={busy||doc.rows.length>=30} onClick={()=>{const id=crypto.randomUUID();edit({...doc,rows:[...doc.rows,{id,name:"Tier "+(doc.rows.length+1),color:"#c4b5fd",imageIds:[]}]});setActiveRow(id);}}>Tier行を追加</button>
      </div>
      {selected && <div className={styles.selection} aria-label="選択画像の配置">
        <p>{data.images.find(i=>i.id===selected.imageId)?.name} の配置</p>
        <div className={styles.toolbar}>{doc.rows.map(r=><button key={r.id} disabled={busy} onClick={()=>place(selected,r.id,r.imageIds.length)}>ここに配置：{r.name}</button>)}</div>
        <div className={styles.toolbar}>
          {selectedRow && <>
            <button disabled={busy||selected.index===0} onClick={()=>place(selected,selectedRow.id,selected.index!-1)}>左へ</button>
            <button disabled={busy||selected.index===selectedRow.imageIds.length-1} onClick={()=>place(selected,selectedRow.id,selected.index!+2)}>右へ</button>
            <button disabled={busy} onClick={()=>{setRow(selectedRow.id,{imageIds:selectedRow.imageIds.filter((_,i)=>i!==selected.index)});setSelected(null);}}>取り除く</button>
          </>}
          <button onClick={()=>setSelected(null)}>選択を解除</button>
        </div>
      </div>}</>}
    </section>
    {!libraryOnly && <section className={styles.panel} aria-label="保存済み作品"><h2>保存済みTier表</h2>{!workList.page.items.length && <p className={styles.muted}>このページに作品はありません。</p>}{workList.page.items.map(work => <div key={work.id} className={styles.work}><div><strong>{work.title || "無題のTier表"}</strong><p className={styles.muted}>{new Date(work.updated_at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}（日本時間）</p></div><div className={styles.toolbar}><button disabled={busy} onClick={() => openWork(work)}>再編集</button><button disabled={busy} onClick={() => openCorrelation(work)}>{hasCorrelation(work.id) ? "相関図を編集" : "相関図を追加"}</button><button disabled={busy} onClick={() => mutation({ action: "delete-work", id: work.id, revision: work.revision }, "保存済みのTier表を削除しますか？関連する相関図やOBSセットから先に外してください。")}>作品を削除</button></div></div>)}
      <CreatorPager label="作品" index={workList.index} hasNext={!!workList.page.nextCursor} busy={busy} loading={workList.loading} error={workList.error} onPage={index => void run(() => workList.load(index))} onRetry={() => void run(() => workList.load(workList.retryTarget))} />
    </section>}
  </AdminPageLayout>;
}
