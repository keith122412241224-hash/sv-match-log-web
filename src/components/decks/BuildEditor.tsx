"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { ImagePlus, Minus, Plus, ScanLine } from "lucide-react";
import { useEffect, useState, useRef, type RefObject } from "react";
import { Button } from "@/components/Button";
import { useRecipeScan } from "./RecipeScan";
import { Input } from "@/components/Field";
import type { SelectableDeck } from "@/components/DeckSelectDialog";
import { buildEditForm, sameBuildCards, type BuildCard, type MemberBuild } from "@/lib/member-decks";

// Keep the full card catalog out of the deck picker and name-only registration.
const RecipeCards = dynamic(() => import("./RecipeCards"), {
  loading: () => <p role="status" className="text-sm text-muted">カードを読み込み中…</p>
});

const BuildConflict = dynamic(() => import("./BuildConflict").then(module => module.BuildConflict), {
  loading: () => <p role="status" className="p-3 text-sm">変更内容を確認中…</p>
});

type Props = {
  deck: SelectableDeck; build?: MemberBuild; imageVersion: number; dirty: RefObject<boolean>;
  busy: boolean; error: string; onCancel: () => void; onSubmit: (form: FormData) => Promise<MemberBuild | undefined>;
};

// Keep the multipart request below the default server action limit, including form fields.
async function prepareImage(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw Error("12MB以下のPNG・JPEG・WebPを選択してください。");
  }
  if (file.size < 850_000) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("画像を縮小できませんでした。");
    for (const max of [2304, 1728, 1296, 960]) {
      const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.9));
      if (blob && blob.size < 850_000) return new File([blob], "recipe.jpg", { type: blob.type });
    }
    throw Error("画像が大きすぎます。小さくしてから再度選択してください。");
  } finally { bitmap.close(); }
}

export function BuildEditor({ deck, build: initial, imageVersion, busy, error, dirty, onCancel, onSubmit }: Props) {
  const [build, setBuild] = useState(initial);
  const [latest, setLatest] = useState<MemberBuild>();
  const [name, setName] = useState(build?.name ?? "");
  const [cards, setCards] = useState<BuildCard[]>(build?.cards ?? []);
  const [showCards, setShowCards] = useState(cards.length > 0);
  const [photo, setPhoto] = useState<File | null>();
  const [preview, setPreview] = useState("");
  const [preparing, setPreparing] = useState(false);
  const pending = useRef<File | null>(null);
  const [warning, setWarning] = useState("");
  const count = cards.reduce((n, c) => n + c.count, 0);
  const image = photo === undefined && build?.has_image ? "/api/my-deck-image/" + build.id + "?rev=" + imageVersion : preview;

  const scan = useRecipeScan(deck.class_name, cards, next => {
    dirty.current = true;
    setCards(next);
    setShowCards(true);
  });
  const readOnly = !!build && !build.revision;
  const locked = readOnly || busy || preparing || scan.reading || scan.confirming;

  useEffect(() => () => { pending.current = null; }, []);

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function choose(file: File) {
    dirty.current = true;
    scan.reset();
    pending.current = file;
    setPreparing(true);
    setWarning("");
    try {
      const prepared = await prepareImage(file);
      if (pending.current !== file) return;
      setPhoto(prepared);
      void scan.read(file);
    } catch (e) {
      setWarning(e instanceof Error && e.name === "Error" ? e.message : "画像を読み込めませんでした。別の画像を選択してください。");
    } finally { pending.current = null; setPreparing(false); }
  }

  if (latest && build) {
    return <BuildConflict original={build} latest={latest} name={name.trim()} cards={cards} photo={photo} preview={preview}
      onResolve={choices => {
        const nextCards = choices.cards === "mine" ? cards : latest.cards;
        setName(choices.name === "mine" ? name : latest.name);
        setCards(nextCards);
        setShowCards(nextCards.length > 0);
        if (choices.image !== "mine") { setPhoto(undefined); setPreview(""); }
        scan.reset();
        setWarning("");
        dirty.current = Object.values(choices).includes("mine");
        setBuild(latest);
        setLatest(undefined);
      }} />;
  }

  const changed = !build || name.trim() !== build.name || !sameBuildCards(cards, build.cards) ||
    !!photo || (photo === null && build.has_image);
  return <form className="flex min-h-0 flex-col" onSubmit={async event => {
    event.preventDefault();
    if (locked || !changed || !name.trim()) return;
    const conflict = await onSubmit(buildEditForm(deck.id, build, name, cards, photo));
    if (conflict) setLatest(conflict);
  }}>
    <div className="overflow-y-auto px-4 py-3">
      {readOnly && <p role="alert" className="mb-3 text-sm text-amber-800">更新状況を確認できないため、この構築は閲覧のみです。再読み込みしてください。</p>}
      <fieldset disabled={readOnly || busy || preparing} className="grid gap-4">
        <legend className="mb-3 font-bold">{build ? "レシピ・編集" : "構築を追加"}</legend>
        <label className="grid gap-1.5 text-sm font-bold">構築名
          <Input required maxLength={40} value={name} placeholder="例：アリス採用型"
            onChange={e => { dirty.current = true; setName(e.target.value); }} />
          {!build && <span className="text-xs font-normal text-muted">名前だけでも登録できます。登録した構築は「使用中」になります。</span>}
        </label>
        <div className="grid gap-2 border-t border-slate-200 pt-3">
          <h4 className="text-sm font-bold">レシピ画像 <span className="font-normal text-muted">任意・1枚</span></h4>
          {!image && <p className="text-xs leading-relaxed text-muted">ゲームのデッキ画像を選ぶと、カード名と枚数を自動で読み取ります。QRコード付きの元画像がおすすめです。</p>}
          {image && <a href={image} target="_blank" rel="noopener noreferrer" aria-label="レシピ画像を別のタブで開く">
            <Image unoptimized src={image} alt="レシピ画像" width={600} height={360}
              className="max-h-44 w-full sm:max-h-64 rounded-lg bg-slate-50 object-contain" />
          </a>}
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative flex min-h-11 cursor-pointer items-center gap-2 overflow-hidden rounded-md border border-slate-300 px-3 text-sm font-semibold focus-within:ring-2">
              <ImagePlus size={17} aria-hidden />{preparing ? "画像を確認中…" : image ? "画像を変更" : "画像を選択"}
              <input type="file" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="レシピ画像を選択"
                disabled={preparing} accept="image/png,image/jpeg,image/webp" onChange={e => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void choose(file);
                }} />
            </label>
            {image && scan.canRead && <Button variant="secondary" type="button" disabled={preparing}
              onClick={() => void scan.read(photo || image)}><ScanLine size={17} aria-hidden />画像から読み取る</Button>}
            {image && <Button variant="ghost" type="button" disabled={preparing} onClick={() => {
              scan.reset(); dirty.current = true; setPhoto(null); setPreview(""); setWarning("");
            }}>画像を外す</Button>}
            {build?.has_image && photo !== undefined && <Button variant="ghost" type="button" disabled={preparing}
              onClick={() => { scan.reset(); setPhoto(undefined); setPreview(""); setWarning(""); }}>元の画像に戻す</Button>}
          </div>
          {!image && <p className="text-xs text-muted">PNG・JPEG・WebP（12MBまで）。画像付きの構築は10件まで。</p>}
          {scan.feedback}
          {warning && <p className="text-sm text-red-800" role="alert">{warning}</p>}
        </div>
        <div className="border-t border-slate-200">
          <button type="button" className="flex min-h-12 w-full items-center justify-between gap-2 text-sm font-bold" aria-expanded={showCards}
            onClick={() => setShowCards(!showCards)}>
            <span>採用カード <span className="font-normal text-muted">任意</span></span>
            <span className="inline-flex items-center gap-2 tabular-nums text-emerald-700">
              {count} / 40枚{showCards ? <Minus size={17} aria-hidden /> : <Plus size={17} aria-hidden />}
            </span>
          </button>
          {showCards && <RecipeCards className={deck.class_name} cards={cards} total={count}
            onChange={items => { scan.reset(); dirty.current = true; setCards(items); }} />}
        </div>
      </fieldset>
    </div>
    <div className="grid shrink-0 gap-2 border-t border-slate-200 p-3">
      {build !== initial && !error && <p role="status" className="text-xs text-muted">
        {changed ? "変更内容を確認してから保存してください。" : "保存済みの最新の内容を表示しています。"}
      </p>}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>戻る</Button>
        <Button type="submit" disabled={locked || !changed || !name.trim()}>{busy ? "保存中…" : build ? "変更を保存" : "構築を登録"}</Button>
      </div>
    </div>
  </form>;
}
