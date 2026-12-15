"use client";

import { useEffect, useState } from "react";
import type { ReportSummary } from "@/lib/environment-report";
import { ReportList } from "./ReportList";

export function EnvironmentReports({ articleQuery }: { articleQuery: string }) {
  const [attempt, setAttempt] = useState(0);
  const [archive, setArchive] = useState<{ reports: ReportSummary[]; loadedAt: number } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/environment/reports", { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw new Error();
        const rows: ReportSummary[] = await res.json();
        if (!controller.signal.aborted) setArchive({ reports: rows, loadedAt: Date.now() });
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  if (failed) return <div role="alert" className="rounded-md border bg-white p-5">
    <p>環境レポートを取得できませんでした。</p>
    <button type="button" className="mt-3 min-h-11 rounded-md border px-4" onClick={() => { setFailed(false); setAttempt(n => n+1); }}>再試行</button>
  </div>;
  if (!archive) return <p role="status" className="rounded-md border bg-white p-5">環境レポートを読み込み中…</p>;
  return <ReportList reports={archive.reports} member={{ articleQuery, loadedAt: archive.loadedAt }} />;
}
