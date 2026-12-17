"use client";

import Image from "next/image";
import { useState } from "react";

type Props = { src: string; size: number; color: string; label: string; fallback: string };

export function DeckPortrait({ src, size, color, label, fallback }: Props) {
  const [failed, setFailed] = useState(false);
  // The 96px WebP is already sized for high-density screens. Avoid a separate
  // optimizer request per display size when the same deck appears repeatedly.
  return (
    <span title={label} className="inline-flex shrink-0 overflow-hidden rounded-full bg-slate-100"
      style={{ width: size, height: size, border: `2px solid ${color}` }}>
      <Image key={failed ? fallback : src} src={failed ? fallback : src}
        alt={label} width={size} height={size} unoptimized
        className={failed ? "h-full w-full scale-[2.15]" : "h-full w-full object-cover"}
        onError={failed ? undefined : () => setFailed(true)} />
    </span>
  );
}
