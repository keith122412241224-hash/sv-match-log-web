"use client";
import { AdminPageLayout } from "@/components/AppHeader";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowUp, ImagePlus } from "lucide-react";
import { ArtworkPngButton } from "./ArtworkPngButton";
import ui from "./Correlation.module.css";
import type { CreatorImage, TierWork } from "@/lib/creator/model";
import { boundNode, newCorrelationDocument, parseCorrelation, removeNode, visibleCorrelation, type CorrelationDocument, type CorrelationEdge, type CorrelationNode, type CorrelationWork } from "@/lib/creator/correlation";
import { linkedDeck, matchupCandidates, sameSelection, withAutomaticData, type DataSelection, type MatchupCandidate, type MatchupData } from "@/lib/creator/matchup-data";
import { DASHBOARD_PERIODS, dashboardPeriodLabel, formatDashboardRange } from "@/lib/environment-dashboard-period";
import { RANK_ATOMS } from "@/lib/rank-selection";
import { RankMultiSelect } from "@/components/RankMultiSelect";
import { formatJstDateTime } from "@/lib/utils";
import { useUnsavedChanges } from "./useUnsavedChanges";
import { ReviewImport } from "./ReviewImport";
import { isReviewValue, missingReviewValue, restoreReviewValues, reversedEdge } from "@/lib/creator/review-graph";
import { resolveReviewImages, type ReviewSource, type ReviewResult } from "@/lib/creator/review-import";
import { REVIEW_ICON_PREFIX } from "@/lib/creator/model";
import { CorrelationCanvas } from "./CorrelationCanvas";
import { mergeCreatorImages, type ImagePage } from "@/lib/creator/pagination";
import { CreatorPager, useCreatorPage } from "./CreatorPager";
import styles from "./Creator.module.css";

const zoomLevels = [
  ["fit", "幅に合わせる", "100%"],
  ["large", "1.5倍", "150%"],
  ["double", "2倍", "200%"],
  ["actual", "原寸で確認", "1920px"]
] as const;

function jumpTo(id: string) {
  const target = document.getElementById(id);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: "start" });
}

// Start in the middle, then spread added images out so they are immediately draggable.
function nextPosition(nodes: CorrelationNode[]) {
  for (const y of [448, 656, 240, 864]) {
    for (const x of [880, 1080, 680, 1280, 480, 1480, 280, 1680, 80]) {
      if (nodes.every(n => x + 160 <= n.x || n.x + n.width <= x || y + 184 <= n.y || n.y + n.height <= y)) return { x, y };
    }
  }
  return { x: 880, y: 448 };
}

export function CorrelationEditor({ tier, initial, images: initialImages, library, displayNames: initialNames = {}, environments, defaultEnvironment, importReview }: { importReview?: string; tier: TierWork | null; initial: CorrelationWork | null; images: CreatorImage[]; library: ImagePage; displayNames?: Record<string,string>; environments: {id:string;name:string}[]; defaultEnvironment:string }) {
  const router = useRouter();
  const imageList = useCreatorPage<CreatorImage, ImagePage>("images", library);
  const [references, setReferences] = useState(initialImages);
  const [referenceNames, setReferenceNames] = useState(initialNames);
  const images = mergeCreatorImages(references, imageList.page.items);
  const displayNames = { ...referenceNames, ...imageList.page.displayNames };
  const initialDocument = initial?.document ?? newCorrelationDocument();
  const [work,setWork] = useState(initial), [doc,setDoc] = useState(initialDocument);
  const [dirty,setDirty] = useState(false), [busy,setBusy] = useState(false), [transparent,setTransparent] = useState(false);
  const [selected,setSelected] = useState(initialDocument.nodes[0]?.id ?? "");
  const preview = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<(typeof zoomLevels)[number]>(zoomLevels[0]);
  const [relatedOnly, setRelatedOnly] = useState(false);
  const [source,setSource] = useState(initialDocument.nodes[0]?.id ?? ""), [target,setTarget] = useState(initialDocument.nodes[1]?.id ?? "");
  const [asset,setAsset] = useState(library.items[0]?.id ?? "");
  const [notice,setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const [candidates,setCandidates]=useState<MatchupCandidate[]|null>(null), [chosen,setChosen]=useState<string[]>([]);
  const [minimum,setMinimum]=useState(30), [threshold,setThreshold]=useState(55);
  const selection:DataSelection=doc.dataSelection??{environment:defaultEnvironment,period:"7d",ranks:RANK_ATOMS};
  const operation = useRef(false);
  const confirmLeave = useUnsavedChanges(dirty);
  const name = (imageId: string) => displayNames[imageId] ?? images.find(i => i.id === imageId)?.name ?? "画像なし";
  const nodeName = (nodeId: string) => { const index = doc.nodes.findIndex(n => n.id === nodeId); return index < 0 ? "削除済み" : `${index + 1}. ${name(doc.nodes[index].imageId)}`; };
  const visible = visibleCorrelation(doc);
  const hiddenCount = doc.nodes.length - visible.nodes.length;
  const selectedNode = doc.nodes.find(n => n.id === selected);
  const selectedVisible = visible.nodes.find(n => n.id === selected);
  const relatedEdges = doc.edges.filter(e => e.sourceNodeId === selected || e.targetNodeId === selected);
  const connected = doc.edges.some(e => (e.sourceNodeId === source && e.targetNodeId === target) ||
    (e.sourceNodeId === target && e.targetNodeId === source));
  function centerOn(node?: CorrelationNode) {
    requestAnimationFrame(() => {
      const frame = preview.current;
      if (!frame) return;
      frame.scrollLeft = (node ? (node.x + node.width / 2) / 1920 : 0.5) * frame.scrollWidth - frame.clientWidth / 2;
      frame.scrollTop = (node ? (node.y + node.height / 2) / 1080 : 0.5) * frame.scrollHeight - frame.clientHeight / 2;
    });
  }
  function importGraph(draft: ReviewResult) {
    if (draft.kind !== "correlation" || tier || operation.current || !confirmLeave()) return false;
    const { document, images: portraits } = draft;
    setWork(null);
    setDoc(document);
    setReferences(portraits);
    setReferenceNames(Object.fromEntries(portraits.map(i => [i.id, i.name.slice(REVIEW_ICON_PREFIX.length)])));
    setDirty(true);
    setSelected(visibleCorrelation(document).nodes[0]?.id ?? document.nodes[0].id);
    setSource(document.nodes[0].id);
    setTarget(document.nodes[1].id);
    setCandidates(null);
    setChosen([]);
    setRelatedOnly(false);
    setZoom(zoomLevels[0]);
    setNotice(null);
    window.history.replaceState(null, "", "/admin/creator/correlation/new");
    requestAnimationFrame(() => preview.current?.scrollTo(0, 0));
    return true;
  }
  function addImage() {
    if (!asset || busy || doc.nodes.length >= 300) return;
    const node = { id: crypto.randomUUID(), imageId: asset, ...nextPosition(doc.nodes), width: 160, height: 184 };
    edit({ ...doc, nodes: [...doc.nodes, node] });
    setSelected(node.id);
    if (!source) setSource(node.id);
    else setTarget(node.id);
  }
  function edit(next: CorrelationDocument) {
    const ids = new Set(next.nodes.map(n => n.imageId));
    setReferences(images.filter(i => ids.has(i.id)));
    setReferenceNames(Object.fromEntries(Object.entries(displayNames).filter(([id]) => ids.has(id))));
    setDoc(next); setDirty(true); setCandidates(null);
  }
  function move(node: CorrelationNode) {
    const original = doc.nodes.find(n => n.id === node.id);
    if (!original || operation.current ||
      (node.x === original.x && node.y === original.y && node.width === original.width && node.height === original.height)) return;
    setDoc(old => ({ ...old, nodes: old.nodes.map(n => n.id === node.id ? node : n) }));
    setDirty(true);
  }
  async function request(body: Record<string,unknown>) {
    const response = await fetch("/admin/creator/api",{ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || "相関図を保存できませんでした。");
    return result;
  }
  async function run(task: () => Promise<void>) {
    if (operation.current) return;
    operation.current = true; setBusy(true); setNotice(null);
    try { await task(); } catch (error) { setNotice({ error: true, text: error instanceof Error ? error.message : "処理に失敗しました。" }); }
    finally { operation.current = false; setBusy(false); }
  }
  const hasDraftIcons = references.some(image => image.reviewIcon);
  function restoreStats() {
    void run(async () => {
      const response = await fetch("/admin/creator/review", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "確定版を取得できませんでした。");
      const review: ReviewSource = result;
      const decks = new Map(images.flatMap(i => i.archetype_id ? [[i.id, i.archetype_id] as const] : []));
      const { restored, document } = restoreReviewValues(doc, decks, review.pairs);
      if (!restored) throw Error("この確定版に対応する対面がありません。対象環境と画像の標準デッキ設定をご確認ください。");
      if (!window.confirm(`${review.environmentName}（${formatJstDateTime(review.asOf)} JST）の確定版で、未入力の矢印${restored}本に勝率・対戦数を補います。作成時と異なる版の可能性があります。よろしいですか？`)) return;
      edit(document);
      setNotice({ error: false, text: "勝率と対戦数を補いました。内容を確認して相関図を保存してください。" });
    });
  }
  async function loadData():Promise<MatchupData> {
    if (hasDraftIcons) throw Error("実測データを取得するには、先に相関図を保存してください。");
    return request({action:"load-matchups",selection,imageIds:[...new Set(doc.nodes.map(n=>n.imageId))]});
  }
  function updateEdge(edge:CorrelationEdge) {
    if(operation.current)return;
    const next={...doc,edges:doc.edges.map(e=>e.id===edge.id?edge:e)};
    if(edge.dataSource!=="auto") {edit(next);return;}
    // Clear old-perspective values before fetching: failure must not relabel them.
    const cleared={...edge,winRate:null,matchCount:null,dataSnapshot:undefined};
    edit({...next,edges:next.edges.map(e=>e.id===edge.id?cleared:e)});
    void run(async()=>{const data=await loadData();edit({...next,dataSelection:selection,edges:next.edges.map(e=>e.id===edge.id?withAutomaticData(next,cleared,data):e)});});
  }
  function addEdge() {
    setRelatedOnly(false);
    void run(async()=>{
      const automatic=!hasDraftIcons && !!selection.environment && !!linkedDeck(doc,source,images) && !!linkedDeck(doc,target,images);
      const edge:CorrelationEdge={id:crypto.randomUUID(),sourceNodeId:source,targetNodeId:target,origin:"manual",label:"有利",visible:true,dataSource:automatic?"auto":"manual"};
      const next=parseCorrelation({...doc,edges:[...doc.edges,edge]});edit(next);
      if(automatic){const data=await loadData();edit({...next,dataSelection:selection,edges:next.edges.map(e=>e.id===edge.id?withAutomaticData(next,e,data):e)});}
    });
  }
  function dataStatus(edge:CorrelationEdge) {
    const a=linkedDeck(doc,edge.sourceNodeId,images),b=linkedDeck(doc,edge.targetNodeId,images),snapshot=edge.dataSnapshot;
    if(!a||!b)return "デッキ未設定 — 共通画像ライブラリで標準デッキを選択するか、手動入力をご利用ください。";
    if (isReviewValue(edge)) return missingReviewValue(edge) ? "確定版の数値が未取得です。" : "総合環境評価の確定時点の実績です。";
    if(edge.dataSource!=="auto")return "手動入力";
    if(!snapshot)return "未取得 — データを更新してください。手動入力にも切り替えられます。";
    if(!sameSelection(selection,snapshot.selection)||a!==snapshot.sourceDeckId||b!==snapshot.targetDeckId)return "条件が変更されています — 表示中の値を更新するには「データを更新」を押してください。";
    const range = snapshot.effective ? formatDashboardRange(snapshot.start, snapshot.end)
      : `${snapshot.start === null ? "環境全期間" : formatJstDateTime(snapshot.start)} 〜 ${formatJstDateTime(snapshot.end)}（終了時刻を含まない）`;
    return `${edge.matchCount===0?"データなし · ":""}${range} · 取得 ${formatJstDateTime(snapshot.aggregatedAt)}`;
  }
  const obsQuery = transparent ? "?transparent=1" : "";
  return <AdminPageLayout className={`${styles.page} ${ui.editor}`} canLeave={() => !busy && !operation.current && confirmLeave()}>
    <header id="correlation-editor" tabIndex={-1} className={`${styles.header} ${ui.group}`}><div><p className={styles.muted}>相関図メーカー</p><h1>{work ? "相関図を編集" : "新しい相関図"}</h1><p className="break-words">{tier ? `作成元：${tier.document.title || "無題のTier表"}` : "画像を配置して、自由に相性をつなげます。"}</p></div><div className={styles.toolbar}>
      {!tier && <ReviewImport kind="correlation" busy={busy} initialReview={importReview} onCreate={importGraph} />}
      {tier && <Link prefetch={false} className={styles.button} href={`/admin/creator/tier?work=${tier.id}`} onClick={e => { if (busy || operation.current || !confirmLeave()) e.preventDefault(); }}>Tier表に戻る</Link>}<Link prefetch={false} className={styles.button} href="/admin/creator/correlation" onClick={e=>{if(busy||operation.current||!confirmLeave())e.preventDefault();}}>相関図一覧へ</Link></div></header>
    {notice && <p role={notice.error ? "alert" : "status"} className={`${styles.notice} ${notice.error ? styles.error : ""}`}>{notice.text}</p>}
    <div className={ui.bar} aria-busy={busy}>
      <label><span className="sr-only">相関図タイトル</span>
        <input aria-label="相関図タイトル" placeholder="相関図タイトル" value={doc.title ?? ""} maxLength={120} disabled={busy} onChange={e => edit({ ...doc, title: e.target.value })} />
      </label>
      <span className={dirty ? ui.unsaved : ui.badge}>{dirty ? "未保存の変更あり" : work ? "保存済み" : "新規作品（未保存）"}</span>
      <div className={styles.toolbar}>
      <button className={styles.primary} disabled={busy} onClick={() => void run(async () => {
        const document = parseCorrelation(doc);
        const resolved = await resolveReviewImages(images, document.nodes.map(n => n.imageId), request);
        if (resolved.replaced) document.nodes.forEach(n => { n.imageId = resolved.id(n.imageId); });
        const result = await request({ action: "save-correlation", id: work?.id, revision: work?.revision, document });
        if (resolved.replaced) {
          setReferences(resolved.images);
          setReferenceNames(Object.fromEntries(Object.entries(referenceNames).map(([id, label]) => [resolved.id(id), label])));
          setDoc(document);
        }
        if (!work) window.history.replaceState(null, "", `/admin/creator/correlation/${result.correlation.id}`);
        setWork(result.correlation); setDirty(false); setNotice({ error: false, text: "相関図を保存しました。OBSを再読み込みすると反映されます。" });
      })}>{busy ? "処理中…" : "相関図を保存"}</button>
      <ArtworkPngButton preview={preview} kind="correlation" busy={busy || !visible.nodes.length} />
      {tier && work && <a className={styles.button} href={`/admin/obs/set/${tier.id}${obsQuery}`} target="_blank" rel="noreferrer">セットOBS</a>}
      {work && <a className={styles.button} href={`${tier ? `/admin/obs/correlation/${tier.id}` : `/admin/obs/correlation-work/${work.id}`}${obsQuery}`} target="_blank" rel="noreferrer">相関図OBS</a>}
      </div>
    </div>
    {work && doc.edges.some(missingReviewValue) &&
      <div className={ui.head}>
        <p className={styles.muted}>勝率・対戦数が空の矢印があります。配置と入力済みの数値は保持されます。</p>
        <button type="button" disabled={busy} onClick={restoreStats}>確定版から勝率・対戦数を補う</button>
      </div>}
    <section id="correlation-board" tabIndex={-1} className={`${styles.panel} ${ui.board}`} aria-label="相関図キャンバス">
      <div className={ui.head}>
        <h2>キャンバス <span className={ui.badge}>画像 {visible.nodes.length} 枚　矢印 {visible.edges.length} 本</span></h2>
        <div className={ui.zoom} role="group" aria-label="キャンバスの表示倍率">
          {zoomLevels.map(level => <button type="button" key={level[0]} aria-pressed={level === zoom}
            onClick={() => { setZoom(level); centerOn(selectedVisible); }}>{level[1]}</button>)}
        </div>
      </div>
      <div data-correlation-preview ref={preview} className={ui.preview} data-zoomed={zoom[0] !== "fit"} data-transparent={transparent}>
        <div style={{ width: zoom[2], position: "relative" }}>
          <CorrelationCanvas document={doc} images={images} displayNames={displayNames} title={tier?.document.title ?? doc.title ?? ""}
            transparent={transparent} selectedId={selected} onSelect={setSelected} onMove={move} disabled={busy} />
          {doc.nodes.length < 2 ? <button className={ui.empty} type="button" onClick={() => jumpTo("correlation-add")}>
            <ImagePlus size={18} aria-hidden="true" />{doc.nodes.length ? "もう1枚追加する" : "画像を追加する"}
          </button> : !visible.edges.length && <button className={ui.empty} type="button"
            onClick={() => { setRelatedOnly(false); jumpTo(doc.edges.length ? "correlation-edges" : "correlation-connect"); }}>
            {doc.edges.length ? "表示する矢印を選ぶ" : "矢印を追加する"}
          </button>}
        </div>
      </div>
      <div className={ui.head}>
        {hiddenCount > 0 ? <p className={styles.muted} role="status">
          矢印がつながっていない画像{hiddenCount}枚は非表示です。矢印を追加・再表示すると図に戻ります。
        </p> : <p className={styles.muted}>ドラッグで移動。矢印キーで1px、Shiftと矢印キーで10pxずつ調整できます。</p>}
        <div className={ui.rowActions}>
          <button type="button" className={ui.jump} onClick={() => jumpTo("correlation-add")}>画像を追加</button>
          {hiddenCount > 0 && doc.nodes.length >= 2 && <button type="button" onClick={() => jumpTo("correlation-connect")}>矢印をつなぐ</button>}
          <button type="button" onClick={() => jumpTo("correlation-edges")}>矢印を編集</button>
          <button type="button" onClick={() => jumpTo("correlation-data")}>集計・候補</button>
        </div>
      </div>
      <div className={ui.tools}>
          <label className={styles.check}><input type="checkbox" checked={doc.showTitle} disabled={busy} onChange={e => edit({ ...doc,showTitle:e.target.checked })} />相関図タイトルを表示</label>
          <label className={styles.check}><input type="checkbox" checked={doc.showNames} disabled={busy} onChange={e => edit({ ...doc,showNames:e.target.checked })} />デッキ名を表示</label>
          <label className={styles.check}><input type="checkbox" checked={doc.showLabels !== false} disabled={busy} onChange={e=>edit({...doc,showLabels:e.target.checked})} />矢印ラベルを表示</label>
          <label className={styles.check}><input type="checkbox" checked={doc.showStats !== false} disabled={busy} onChange={e=>edit({...doc,showStats:e.target.checked})} />勝率・対戦数を表示</label>
          <label className={styles.check}><input type="checkbox" checked={transparent} disabled={busy} onChange={e => setTransparent(e.target.checked)} />OBSの背景を透明にする</label>
        </div>
      <p className={styles.muted}>PNGは濃紺の背景で1920×1080に保存します。背景の透過はOBSのみに反映されます。</p>
    </section>
    <div className={ui.placement}>
      <section id="correlation-add" className={`${styles.panel} ${ui.group}`} tabIndex={-1} aria-label="画像を追加">
        <h2>画像を追加</h2>
        <label>ライブラリの画像
          <select aria-label="追加する画像" value={asset} disabled={busy} onChange={e => setAsset(e.target.value)}>
            <option value="">選択してください</option>{imageList.page.items.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        </label>
        <button className={styles.primary} disabled={busy || !asset || doc.nodes.length >= 300} onClick={addImage}>画像ノードを追加</button>
        <CreatorPager label="画像" index={imageList.index} hasNext={!!imageList.page.nextCursor} busy={busy} loading={imageList.loading} error={imageList.error} onPage={index => void run(async () => { await imageList.load(index); setAsset(""); })} onRetry={() => void run(async () => { await imageList.load(imageList.retryTarget); setAsset(""); })} />
        <a className={styles.button} href="/admin/creator/images" target="_blank" rel="noreferrer">共通画像ライブラリを開く</a>
        <p className={styles.muted}>追加した画像は矢印をつなぐと図に表示されます。</p>
      </section>
      <section className={styles.panel} aria-label="ノード設定">
        <h2>画像の位置とサイズ</h2>
        <label>選択ノード<select aria-label="選択ノード" value={selected} disabled={busy}
          onChange={e => { setSelected(e.target.value); centerOn(doc.nodes.find(n => n.id === e.target.value)); }}>
          <option value="">選択してください</option>{doc.nodes.map(n => <option key={n.id} value={n.id}>{nodeName(n.id)}</option>)}
        </select></label>
        {selectedNode ? <>
          {!selectedVisible && <p className={styles.muted}>この画像は非表示です。接続元か接続先に指定して矢印をつなげます。</p>}
          <div className={ui.fields}>{(["x","y"] as const).map(key => <label key={key}>{key.toUpperCase()}座標<input aria-label={`${key.toUpperCase()}座標`} type="number" min={0} max={(key === "x" ? 1920 - selectedNode.width : 1080 - selectedNode.height)} value={Math.round(selectedNode[key])} disabled={busy} onChange={e => move(boundNode(selectedNode,{ [key]: Number(e.target.value) }))} /></label>)}</div>
          <div className={styles.toolbar}><span>サイズ</span>{([ ["S",96], ["M",160], ["L",240] ] as const).map(([label,size]) => <button key={label} disabled={busy} aria-pressed={selectedNode.width === size} aria-label={`画像サイズ${label}`} onClick={() => move(boundNode(selectedNode,{ width: size, height: Math.round(size * 1.15) }))}>{label}</button>)}</div>
          <div className={ui.rowActions}>
            <button disabled={busy} onClick={() => { setSource(selected); if (target === selected) setTarget(""); }}>接続元にする</button>
            <button disabled={busy} onClick={() => { setTarget(selected); if (source === selected) setSource(""); }}>接続先にする</button>
          </div>
          <button className={ui.danger} disabled={busy} onClick={() => { if (!window.confirm("このノードと接続している矢印を削除しますか？画像ライブラリとTier表は残ります。")) return; edit(removeNode(doc,selected)); if (source === selected) setSource(""); if (target === selected) setTarget(""); setSelected(""); }}>ノードを削除</button>
        </> : <p className={styles.muted}>キャンバスの画像を選択してください。</p>}
      </section>
      <section id="correlation-connect" tabIndex={-1} className={`${styles.panel} ${ui.group}`} aria-label="矢印の追加">
        <h2>矢印を追加</h2>
      <div className="grid gap-3">
        <label>接続元（有利）<select aria-label="接続元" value={source} disabled={busy} onChange={e => setSource(e.target.value)}><option value="">選択してください</option>{doc.nodes.map(n => <option key={n.id} value={n.id}>{nodeName(n.id)}</option>)}</select></label>
        <label>接続先<select aria-label="接続先" value={target} disabled={busy} onChange={e => setTarget(e.target.value)}><option value="">選択してください</option>{doc.nodes.map(n => <option key={n.id} value={n.id}>{nodeName(n.id)}</option>)}</select></label>
        <button className={styles.primary} disabled={busy || !source || !target || source === target || connected || doc.edges.length >= 600} onClick={addEdge}>矢印を追加</button>
      </div>
        {connected && <p className={styles.muted}>この組み合わせには矢印があります。「矢印を編集」で再表示や方向の反転ができます。</p>}
        {source && target === source && <p className={styles.muted}>別の画像を選択してください。</p>}
        {hasDraftIcons ? <p className={styles.muted}>総合評価の矢印には、確定時点の勝率と対戦数を表示します。別の集計期間での自動取得は保存後に利用できます。</p> :
        <p className={styles.muted}>標準デッキが設定された画像同士では、接続元から見た勝率と対戦数を自動で表示します。重なった画像を離すと矢印が見えます。</p>}
      </section>
    </div>
    <section id="correlation-edges" className={`${styles.panel} ${ui.group}`} tabIndex={-1} aria-label="矢印設定">
      <div className={ui.head}>
        <h2>相性矢印</h2>
        <label className={styles.check}>
          <input type="checkbox" checked={!!selectedNode && relatedOnly} disabled={!selectedNode}
            onChange={e => setRelatedOnly(e.target.checked)} />選択中の画像に関係する矢印のみ（{relatedEdges.length}本）
        </label>
        <button className={ui.jump} onClick={() => jumpTo("correlation-board")}>キャンバスへ戻る</button>
      </div>
      <p className={styles.muted}>両方向の矢印も数値は接続元から見た値です。自動取得の条件は「データ集計条件」で変更できます。</p>
      {relatedOnly && selectedNode && !relatedEdges.length && doc.edges.length > 0 && <p>選択した画像につながる矢印はありません。</p>}
      {!doc.edges.length && <p className={styles.muted}>接続元・接続先を選んで矢印を追加してください。1ペア1本です。</p>}
      <div className={ui.edgeList}>
      {doc.edges.map((edge,index) => (relatedOnly && selectedNode && !relatedEdges.includes(edge)) ? null :
        <div key={edge.id} className={ui.edge} data-edge-editor={edge.id}>
        <strong>{nodeName(edge.sourceNodeId)} {edge.type === "bidirectional" ? "↔" : "→"} {nodeName(edge.targetNodeId)}</strong>
        <label>データソース<select aria-label={`矢印${index+1}のデータソース`} value={isReviewValue(edge) ? "review" : edge.dataSource??"manual"} disabled={busy || hasDraftIcons} onChange={e=>updateEdge({...edge,dataSource:e.target.value as "auto"|"manual",dataSnapshot:undefined})}>{isReviewValue(edge) && <option value="review" disabled>確定版</option>}<option value="auto">自動</option><option value="manual">手動</option></select></label>
        <p className={styles.muted} data-edge-data-status={edge.id}>{dataStatus(edge)}</p>
        <label>種類<select aria-label={`矢印${index+1}の種類`} value={edge.type ?? "forward"} disabled={busy} onChange={e=>edit({...doc,edges:doc.edges.map(v=>v.id===edge.id?{...v,type:e.target.value as "forward"|"bidirectional"}:v)})}><option value="forward">片方向</option><option value="bidirectional">両方向</option></select></label>
        <label>ラベル<input aria-label={`矢印${index+1}のラベル`} value={edge.label} maxLength={60} disabled={busy} onChange={e => edit({ ...doc,edges:doc.edges.map(v => v.id === edge.id ? {...v,label:e.target.value} : v) })} /></label>
        <div className={ui.fields}>{(["winRate","matchCount"] as const).map(key=><label key={key}>{key === "winRate" ? "勝率（%）" : "対戦数"}<input aria-label={`矢印${index+1}の${key === "winRate" ? "勝率" : "対戦数"}`} type="number" min={0} max={key === "winRate" ? 100 : Number.MAX_SAFE_INTEGER} step={key === "winRate" ? "any" : 1} value={edge[key] ?? ""} disabled={busy||edge.dataSource==="auto"} onChange={e=>edit({...doc,edges:doc.edges.map(v=>v.id===edge.id?{...v,dataSource:"manual" as const,[key]:e.target.value === "" ? null : Number(e.target.value)}:v)})} /></label>)}</div>
        <div className={styles.toolbar}><label className={styles.check}><input type="checkbox" aria-label={`矢印${index+1}を表示`} checked={edge.visible} disabled={busy} onChange={e => edit({ ...doc,edges:doc.edges.map(v => v.id === edge.id ? {...v,visible:e.target.checked} : v) })} />表示</label>
          <button disabled={busy} onClick={() => updateEdge(reversedEdge(edge))}>方向を反転</button>
          <button className={ui.danger} disabled={busy} onClick={() => {
            if (window.confirm(`${nodeName(edge.sourceNodeId)} と ${nodeName(edge.targetNodeId)} の矢印を削除しますか？`)) {
              edit({ ...doc, edges: doc.edges.filter(v => v.id !== edge.id) });
            }
          }}>矢印を削除</button>
        </div>
      </div>)}
      </div>
    </section>
    <section id="correlation-data" tabIndex={-1} className={`${styles.panel} ${ui.group}`} aria-label="データ集計条件"><h2>データ集計条件</h2>
      <div className={styles.dataFilters}>
        <label>環境<select aria-label="集計する環境" value={selection.environment} disabled={busy} onChange={e=>edit({...doc,dataSelection:{...selection,environment:e.target.value}})}><option value="" disabled>環境を選択</option>{environments.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        <label>期間<select aria-label="集計期間" value={selection.period} disabled={busy||!selection.environment} onChange={e=>edit({...doc,dataSelection:{...selection,period:e.target.value as DataSelection["period"]}})}>{DASHBOARD_PERIODS.map(p=><option key={p.value} value={p.value}>{dashboardPeriodLabel(p.value)}</option>)}</select></label>
        <RankMultiSelect label="ランク・レート帯" value={selection.ranks} disabled={busy||!selection.environment} onApply={ranks=>edit({...doc,dataSelection:{...selection,ranks}})} />
        <button disabled={busy||!selection.environment} onClick={()=>void run(async()=>{const data=await loadData();edit({...doc,dataSelection:selection,edges:doc.edges.map(e=>e.dataSource==="auto"?withAutomaticData(doc,e,data):e)});setNotice({error:false,text:"自動の矢印データを更新しました。作品を保存し、OBSを再読み込みすると反映されます。"});})}>データを更新</button>
      </div>
      <p className={styles.muted}>全ユーザーの本人側＋対戦相手側を合算します。環境・OBSと同じ30分区切りの集計です。条件を変えても手動値は変わりません。自動値は「データを更新」で再取得できます。</p>
    </section>
    <section className={styles.panel} aria-label="相性候補"><h2>相性候補</h2>
      <p className={styles.muted}>相関図内の標準デッキから候補を探します。既存の矢印は保持し、選択した候補だけを追加します。</p>
      <div className={styles.toolbar}>
        <label>最低対戦数<input type="number" min={0} step={1} value={minimum} disabled={busy} onChange={e=>{setMinimum(Number(e.target.value));setCandidates(null);}} /></label>
        <label>有利判定（%）<input type="number" min={50} max={100} step="any" value={threshold} disabled={busy} onChange={e=>{setThreshold(Number(e.target.value));setCandidates(null);}} /></label>
        <button disabled={busy||!selection.environment} onClick={()=>void run(async()=>{setCandidates(null);setChosen([]);const values=matchupCandidates(doc,await loadData(),minimum,threshold);setCandidates(values);setChosen(values.map(v=>v.sourceNodeId+":"+v.targetNodeId));})}>候補を生成</button>
      </div>
      {candidates && <>{!!candidates.length && <div className={ui.rowActions}>
        <span aria-live="polite">{chosen.length} / {candidates.length} 本を選択</span>
        <button disabled={busy} onClick={() => setChosen(candidates.map(c => c.sourceNodeId + ":" + c.targetNodeId))}>全選択</button>
        <button disabled={busy} onClick={() => setChosen([])}>全解除</button>
      </div>}<div className={styles.candidates}>{!candidates.length && <p>条件に合う新しい候補はありません。</p>}{candidates.map(c=>{const key=c.sourceNodeId+":"+c.targetNodeId;return <label className={styles.check} key={key}><input type="checkbox" checked={chosen.includes(key)} disabled={busy} onChange={e=>setChosen(old=>e.target.checked?[...old,key]:old.filter(v=>v!==key))} />{nodeName(c.sourceNodeId)} → {nodeName(c.targetNodeId)}　{c.winRate}% / {c.matchCount}戦</label>;})}</div>
        <button disabled={busy||!chosen.length} onClick={()=>void run(async()=>{const edges:CorrelationEdge[]=candidates.filter(c=>chosen.includes(c.sourceNodeId+":"+c.targetNodeId)).map(c=>({id:crypto.randomUUID(),sourceNodeId:c.sourceNodeId,targetNodeId:c.targetNodeId,origin:"manual",label:"有利",visible:true,type:"forward",dataSource:"auto",winRate:c.winRate,matchCount:c.matchCount,dataSnapshot:c.snapshot}));edit(parseCorrelation({...doc,dataSelection:selection,edges:[...doc.edges,...edges]}));setRelatedOnly(false);setNotice({error:false,text:`${edges.length}本の矢印を追加しました。`});})}>選択した矢印を追加</button>
      </>}
    </section>
    <div className={ui.rowActions}>
      <button className={ui.jump} onClick={() => jumpTo("correlation-editor")}><ArrowUp size={16} aria-hidden="true" className="mr-1 inline" />保存・PNG出力へ戻る</button>
    </div>
    {work && <details className={styles.panel}><summary className="cursor-pointer text-sm font-semibold">相関図の管理・削除</summary><p className={styles.muted}>相関図を削除しても、Tier表と画像ライブラリは残ります。OBSセットで使用中の場合は、先にセットから外してください。</p>
      <button className={ui.danger} disabled={busy || !work} onClick={() => { if (!work || !window.confirm("この相関図を削除しますか？未保存の編集も破棄されます。Tier表は残ります。")) return; void run(async () => { await request({action:"delete-correlation",id:work.id,revision:work.revision}); setDirty(false); router.push(tier ? `/admin/creator/tier?work=${tier.id}` : "/admin/creator/correlation"); }); }}>相関図を削除</button>
    </details>}
  </AdminPageLayout>;
}
