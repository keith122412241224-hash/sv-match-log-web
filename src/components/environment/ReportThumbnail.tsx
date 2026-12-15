"use client";

import Image from "next/image";
import { Newspaper } from "lucide-react";
import { useState } from "react";

export function ReportThumbnail({ cover }: { cover: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!cover || cover === failed) {
    return <span className="grid aspect-video place-items-center rounded-md bg-slate-50 text-muted">
      <Newspaper size={32} aria-hidden="true" />
    </span>;
  }
  return <Image className="aspect-video w-full rounded-md object-contain" alt="" src={cover}
    width={1920} height={1080} unoptimized onError={() => setFailed(cover)} />;
}
