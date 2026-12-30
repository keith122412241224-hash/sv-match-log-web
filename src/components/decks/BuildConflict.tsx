"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/Button";
import { sameBuildCards, type BuildCard, type MemberBuild } from "@/lib/member-decks";
import { catalog } from "@/lib/card-catalog";

const names = new Map(catalog.cards.map(card => [card.id, card.name]));

function recipe(cards: BuildCard[]) {
  if (!cards.length) return "なし";
  return <span className="block text-xs">{cards.map(({ id, count }) =>
    <span key={id} className="block">{names.get(id) ?? "カード " + id} × {count}</span>
  )}</span>;
}

function image(src: string) {
  return src ? <Image unoptimized alt="レシピ画像" src={src} width={250} height={150} className="w-full object-contain" /> : "なし";
}

type Field = "name" | "cards" | "image";
type Choices = Partial<Record<Field, "latest" | "mine">>;

export function BuildConflict({ original, latest, name, cards, preview, photo, onResolve }: {
  original: MemberBuild; latest: MemberBuild; name: string; cards: BuildCard[];
  preview: string; photo?: File | null; onResolve: (choices: Choices) => void;
}) {
  const [choices, setChoices] = useState<Choices>({});
  const fields: { key: Field; label: string; saved: ReactNode; draft: ReactNode }[] = [];
  if (original.name !== name && name !== latest.name) {
    fields.push({ key: "name", label: "構築名", saved: latest.name, draft: name });
  }
  if (!sameBuildCards(original.cards, cards) && !sameBuildCards(latest.cards, cards)) {
    fields.push({ key: "cards", label: "採用カード", saved: recipe(latest.cards), draft: recipe(cards) });
  }
  // has_image cannot distinguish two different photos. Always compare when a
  // replacement or removal could overwrite an image saved in another tab.
  if (photo || (photo === null && original.has_image && latest.has_image)) {
    fields.push({ key: "image", label: "レシピ画像",
      saved: image(latest.has_image ? "/api/my-deck-image/" + latest.id : ""),
      draft: image(photo ? preview : "") });
  }

  return <div className="flex min-h-0 flex-col">
    <div className="grid gap-3 overflow-y-auto px-4 py-3 text-sm">
      <h3 role="alert" className="font-bold text-amber-800">編集中にこの構築が更新されました</h3>
      <p className="[overflow-wrap:anywhere]">保存済みの構築「{latest.name}」{latest.archived && "（非表示）"}</p>
      <p>{fields.length ? "この画面で変更した項目ごとに、残す内容を選んでください。変更していない項目は最新の内容を使います。" :
        "変更内容はすでに保存されています。最新の内容を確認してください。"}</p>
      {fields.map(({ key, label, saved, draft }) => <fieldset className="min-w-0" key={key}>
        <legend className="mb-1 font-bold">{label}</legend>
        <div className="grid grid-cols-2 items-stretch gap-2">
          {(["latest", "mine"] as const).map(option => <label key={option}
            className={"grid min-w-0 cursor-pointer content-start gap-2 rounded-md border px-2 py-3 [overflow-wrap:anywhere] " +
              (choices[key] === option ? "border-emerald-600 bg-emerald-50" : "border-slate-300")}>
            <span className="flex items-center gap-1 font-semibold">
              <input type="radio" name={key} value={option} checked={choices[key] === option}
                onChange={() => setChoices({ ...choices, [key]: option })} />
              {option === "latest" ? "保存済み" : "編集中"}
            </span>
            {option === "latest" ? saved : draft}
          </label>)}
        </div>
      </fieldset>)}
    </div>
    <div className="grid shrink-0 gap-2 border-t border-slate-200 p-3">
      <p className="text-xs text-muted">ここでは保存しません。編集画面で内容を確認できます。</p>
      <Button type="button" disabled={fields.some(field => !choices[field.key])} onClick={() => onResolve(choices)}>
        {fields.length ? "選んだ内容で編集に戻る" : "最新の内容を確認する"}
      </Button>
    </div>
  </div>;
}
