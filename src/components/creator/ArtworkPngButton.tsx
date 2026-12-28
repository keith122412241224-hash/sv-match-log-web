"use client";

import { Download } from "lucide-react";
import { useState, type RefObject } from "react";

// Export the artwork only, never editing controls, the zoom transform or selection handles.
async function exportArtwork(source: HTMLElement, kind: "tier" | "correlation") {
  if (source.dataset.layoutReady === "false") throw Error("画像の読み込みが完了してから、もう一度お試しください。");
  if (source.querySelector("[data-image-missing]")) throw Error("画像を取得できませんでした。ページを再読み込みしてください。");
  const snapshot = source.cloneNode(true) as HTMLElement;
  snapshot.style.background = "#0f172a";
  const host = document.createElement("div");
  host.inert = true;
  host.setAttribute("aria-hidden", "true");
  Object.assign(host.style, { position: "fixed", top: "0", left: "-10000px" });
  host.append(snapshot);
  document.body.append(host);
  try {
    const { toBlob } = await import("html-to-image");
    await document.fonts.ready;
    // Inline each distinct local image once. A failed image must not produce a partial diagram.
    const embedded = new Map<string, string>();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw Error("このブラウザでは画像を作成できません。");
    for (const img of snapshot.querySelectorAll("img")) {
      let data = embedded.get(img.src);
      if (!data) {
        await img.decode();
        const scale = Math.min(1, 1920 / img.naturalWidth, 1080 / img.naturalHeight);
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        context.drawImage(img, 0, 0, canvas.width, canvas.height);
        data = canvas.toDataURL("image/png");
        embedded.set(img.src, data);
      }
      img.src = data;
    }
    const png = await toBlob(snapshot, { width: 1920, height: 1080, pixelRatio: 1, skipFonts: true });
    if (!png?.size) throw Error("PNGを作成できませんでした。");
    const url = URL.createObjectURL(png);
    const link = document.createElement("a");
    link.href = url;
    link.download = "SVML-" + (kind === "tier" ? "Tier表" : "相関図") + "-" + Date.now() + ".png";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  } finally {
    host.remove();
  }
}

export function ArtworkPngButton({ preview, kind, busy }: {
  preview: RefObject<HTMLDivElement | null>; kind: "tier" | "correlation"; busy: boolean;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    const source = preview.current?.querySelector<HTMLElement>(`[data-${kind}-artwork]`);
    if (!source) { setError("プレビューを読み込んでください。"); return; }
    setSaving(true);
    setError("");
    try { await exportArtwork(source, kind); }
    catch (e) {
      setError(e instanceof Error && !(e instanceof DOMException) && /[ぁ-んァ-ン一-龯]/.test(e.message)
        ? e.message : "画像の読み込みを確認して、もう一度PNGを保存してください。");
    } finally { setSaving(false); }
  }
  return <div className="flex flex-wrap items-center gap-2">
    <button className="inline-flex items-center gap-2 font-semibold" type="button" disabled={busy || saving}
      title="表示中の図を濃紺背景の画像で保存します（1920×1080）。Xへの投稿は行いません。"
      onClick={download}><Download aria-hidden="true" size={16} />{saving ? "画像を作成中…" : "PNG保存（X用）"}</button>
    {error && <span role="alert" className="text-sm text-red-800">{error}</span>}
  </div>;
}
