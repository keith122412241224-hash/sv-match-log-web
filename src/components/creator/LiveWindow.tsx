"use client";

import { useCallback, useSyncExternalStore, type ReactNode } from "react";

// Stop a scheduled output without polling or replacing a live broadcast with
// the next edition. A reload still checks the actual window on the server.
export function LiveWindow({ expiresAt, children, fallback }: {
  expiresAt: number; children: ReactNode; fallback?: ReactNode;
}) {
  const subscribe = useCallback((notify: () => void) => {
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      clearTimeout(timer);
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) notify();
      else timer = setTimeout(check, Math.min(remaining, 2_147_483_647));
    };
    check();
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [expiresAt]);
  const expired = useSyncExternalStore(subscribe, () => Date.now() >= expiresAt, () => false);
  if (!expired) return children;
  return fallback ?? <p role="status" className="rounded-md bg-slate-950/90 p-4 text-white">対象環境が切り替わりました。再読み込みしてください。</p>;
}
