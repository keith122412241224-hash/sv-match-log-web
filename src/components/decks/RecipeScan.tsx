"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, ScanLine } from "lucide-react";
import type { BuildCard } from "@/lib/member-decks";
import type { ScanResult } from "@/lib/recipe-scan";
import { Button } from "@/components/Button";

type Found = Extract<ScanResult, { cards: BuildCard[] }>;
type Status =
  | { step: "reading" }
  | { step: "message"; message: string }
  | { step: "confirm"; found: Found }
  | { step: "applied"; found: Found; previous: BuildCard[] };

export function useRecipeScan(deckClass: string, cards: BuildCard[], apply: (next: BuildCard[]) => void) {
  const current = useRef<AbortController | null>(null);
  const report = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>();
  useEffect(() => () => current.current?.abort(), []);

  useEffect(() => {
    if (status && status.step !== "reading") report.current?.scrollIntoView({ block: "nearest" });
  }, [status]);

  function reset() {
    current.current?.abort();
    current.current = null;
    setStatus(undefined);
  }

  function accept(found: Found) {
    setStatus({ step: "applied", found, previous: cards });
    apply(found.cards);
  }

  async function read(source: Blob | string) {
    reset();
    const controller = new AbortController();
    current.current = controller;
    setStatus({ step: "reading" });
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      const { readRecipe } = await import("@/lib/read-recipe");
      controller.signal.throwIfAborted();
      const result = await readRecipe(source, deckClass, controller.signal);
      controller.signal.throwIfAborted();
      if (result.source === "error") {
        setStatus({ step: "message", message: result.message });
      } else if (!cards.length) {
        accept(result);
      } else if (cards.length === result.cards.length && cards.every(c =>
        result.cards.some(found => c.id === found.id && c.count === found.count))) {
        setStatus({ step: "message", message: "読み取ったカードと枚数は現在の入力と一致しています。" });
      } else {
        setStatus({ step: "confirm", found: result });
      }
    } catch {
      if (current.current === controller) {
        setStatus({ step: "message", message: "読み取れませんでした。ゲームの元画像を選ぶか、カード検索から追加してください。" });
      }
    } finally {
      window.clearTimeout(timer);
      if (current.current === controller) current.current = null;
    }
  }

  const reading = status?.step === "reading";
  const found = status && "found" in status ? status.found : null;
  const feedback = status && <div ref={report} className="grid scroll-my-3 gap-1 rounded-lg bg-slate-50 px-3 py-2 text-sm">
    <div role="status" className="grid gap-1">
      {reading && <span className="flex items-center gap-2"><LoaderCircle size={16} className="animate-spin" aria-hidden />端末内で読み取り中…</span>}
      {status.step === "message" && <p>{status.message}</p>}
      {found && <>
        <span className="flex items-center gap-1.5 font-bold text-emerald-700">
          <ScanLine size={16} aria-hidden />{found.source === "qr" ? "QRコード" : "絵柄からの候補"}　{found.cards.length}種類・{found.total}枚
        </span>
        {found.total < 40 && <p className="text-amber-800">
          残り{40 - found.total}枚はカード検索で追加してください。
          {found.missing.length > 0 && <span className="block text-xs">未判定　
            {found.missing.slice(0, 4).map(m => m.row + "段目・左から" + m.column + "番目" + (m.count ? "（" + m.count + "枚）" : "")).join("、")}
            {found.missing.length > 4 ? " ほか" : ""}</span>}
        </p>}
        {status.step === "applied" && <p>{found.source === "art" ? "候補を入力しました。保存前にご確認ください。" : "採用カードに反映しました。"}</p>}
      </>}
    </div>
    {reading && <Button type="button" variant="ghost" onClick={reset}>読み取りを中止</Button>}
    {status.step === "confirm" && <>
      <p>入力済みの採用カードを読み取り結果に置き換えますか？</p>
      <details>
        <summary className="cursor-pointer py-2 font-semibold">読み取り結果を見る</summary>
        <ul className="max-h-44 overflow-auto">{status.found.cards.map((card, i) =>
          <li className="flex justify-between gap-2 py-1" key={card.id}>
            <span>{status.found.names[i]}</span><span className="shrink-0">× {card.count}</span>
          </li>)}</ul>
      </details>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" onClick={reset}>そのまま</Button>
        <Button type="button" onClick={() => accept(status.found)}>置き換える</Button>
      </div>
    </>}
    {status.step === "applied" && <button type="button" className="min-h-10 justify-self-start font-bold text-emerald-700"
      onClick={() => { apply(status.previous); reset(); }}>反映を取り消す</button>}
  </div>;
  return { reading, read, reset, feedback, canRead: !status || status.step === "message", confirming: status?.step === "confirm" };
}
