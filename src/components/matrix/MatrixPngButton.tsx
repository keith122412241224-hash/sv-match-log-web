"use client";

import { Download } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent, type RefObject } from "react";
import { Button } from "@/components/Button";
import { PngSharePreview } from "@/components/PngSharePreview";
import { matrixPngFile, matrixPngSize, MATRIX_PNG_TOO_LARGE } from "@/lib/matrix-png";
import { createLightPngSnapshot } from "@/lib/light-png-snapshot";

// Change only the off-screen light snapshot. A review table scrolls on both axes,
// whereas the measured table already supplies a full-width export target.
function expandForExport(node: HTMLElement) {
  node.querySelectorAll<HTMLElement>("[data-png-only]").forEach(element => { element.hidden = false; element.style.display = "flex"; });
  node.querySelectorAll("[data-png-exclude]").forEach(element => element.remove());
  const scroll = node.querySelector<HTMLElement>(".matrix-scrollbar");
  if (scroll) {
    node.style.padding = "16px";
    Object.assign(scroll.style, { maxHeight: "none", overflow: "visible" });
    const extra = scroll.scrollWidth - scroll.clientWidth;
    if (extra > 0) node.style.width = `${Math.ceil(node.getBoundingClientRect().width) + extra}px`;
  }
}

export function MatrixPngButton({ target, title, disabled, onSavingChange }: {
  target: RefObject<HTMLElement | null>;
  title: string;
  disabled?: boolean;
  onSavingChange?: (saving: boolean) => void;
}) {
  const busy = useRef(false);
  const saveTrigger = useRef<HTMLButtonElement | null>(null);
  const mounted = useRef(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [preview, setPreview] = useState<File | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function saveImage(event: MouseEvent<HTMLButtonElement>) {
    if (!target.current || disabled || busy.current) {
      return;
    }

    busy.current = true;
    saveTrigger.current = event.currentTarget;
    setSaving(true);
    onSavingChange?.(true);
    setSaveError("");
    let removeSnapshot: (() => void) | undefined;
    try {
      const { snapshot: node, remove } = createLightPngSnapshot(target.current);
      removeSnapshot = remove;
      const mobile = window.matchMedia("(max-width: 767px)").matches;
      expandForExport(node);
      matrixPngSize(node, mobile);
      const { toPng } = await import("html-to-image");
      await document.fonts.ready;
      await Promise.all(Array.from(node.querySelectorAll("img"), image => image.decode()));
      if (!mounted.current) return;
      const { pixelRatio } = matrixPngSize(node, mobile);
      const dataUrl = await toPng(node, {
        cacheBust: true,
        // Next image URLs identify each icon through their query string.
        includeQueryParams: true,
        backgroundColor: "#ffffff",
        pixelRatio
      });
      if (!mounted.current) return;
      const filename = `sv-matchup-${new Date().toISOString().slice(0, 10)}.png`;
      if (mobile) setPreview(matrixPngFile(dataUrl, filename));
      else {
        if (!dataUrl.startsWith("data:image/png;base64,")) throw new Error("PNG encoding failed");
        const link = document.createElement("a");
        link.download = filename;
        link.href = dataUrl;
        link.click();
      }
    } catch (error) {
      if (mounted.current) setSaveError(error instanceof RangeError && error.message === MATRIX_PNG_TOO_LARGE
        ? MATRIX_PNG_TOO_LARGE : "PNGを保存できませんでした。画像の読み込みや表示するデッキ数を確認して、もう一度お試しください。");
    } finally {
      removeSnapshot?.();
      busy.current = false;
      if (mounted.current) {
        setSaving(false);
        onSavingChange?.(false);
      }
    }
  }

  return (
    <>
      <Button type="button" variant="secondary" onClick={saveImage} disabled={disabled || saving} aria-busy={saving || undefined}>
        <Download size={17} aria-hidden="true" />
        {saving ? "画像を作成しています…" : "PNG保存"}
      </Button>
      {saving ? <p role="status" className="text-sm text-muted">画像を作成しています…</p> : null}
      {saveError ? <p role="alert" className="text-sm text-red-700">{saveError}</p> : null}
      {preview ? <PngSharePreview title={title} first={preview} onClose={() => setPreview(null)}
        dialogTitle={`${title}画像の保存`} returnFocus={saveTrigger.current} /> : null}
    </>
  );
}
