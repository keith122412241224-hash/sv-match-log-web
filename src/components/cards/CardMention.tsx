"use client";

import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Mention } from "@/lib/card-mentions";

type Details = typeof import("@/app/cards/CardGallery").CardDetails;

// If the reader taps two names before the first download completes, open only the last.
let latestRequest = 0;

export function CardMention({ label, ids, children }: Mention & { children?: ReactNode }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [DetailsView, setView] = useState<Details | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

  async function open() {
    if (status === "loading") return;
    const request = ++latestRequest;
    setStatus("loading");
    try {
      // Load the existing search dialog and catalog only on first use.
      const { CardDetails } = await import("@/app/cards/CardGallery");
      if (request === latestRequest) setView(() => CardDetails);
      setStatus("idle");
    } catch {
      setStatus(request === latestRequest ? "error" : "idle");
    }
  }

  return <>
    <button ref={trigger} type="button" aria-haspopup="dialog" aria-busy={status === "loading"}
      aria-label={label + "のカード詳細を開く"} className={children ? undefined : "card-mention"} onClick={open}>{children ?? label}</button>
    {status === "loading" && <span role="status" className="sr-only">カードを読み込み中</span>}
    {status === "error" && <span role="alert" className="text-sm text-rose-700">（読み込めませんでした。カード名をもう一度タップしてください）</span>}
    {DetailsView && createPortal(<DetailsView ids={ids} dismiss={() => {
      setView(null);
      trigger.current?.focus({ preventScroll: true });
    }} />, document.body)}
  </>;
}
