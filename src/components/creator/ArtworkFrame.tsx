"use client";

import { useEffect, useRef, useState } from "react";
import type { LiveOutput } from "@/lib/creator/live-output";
import { LiveArtwork } from "./LiveArtwork";

// Only the outer frame is scaled. The PNG source inside it stays at 1920×1080.
export function ArtworkFrame({ output, transparent }: { output: LiveOutput; transparent: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / 1920));
    if (host.current) observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  return <div ref={host} data-theme="light" className="relative aspect-video w-full overflow-hidden">
    <div className="absolute left-0 top-0 origin-top-left" style={{ width: 1920, height: 1080, transform: "scale(" + scale + ")" }}>
      <LiveArtwork output={output} transparent={transparent} />
    </div>
  </div>;
}
