"use client";

export default function ReportsError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-7xl space-y-4 p-6">
      <h1 className="text-xl font-bold">環境レポート</h1>
      <p role="alert">環境レポートを表示できませんでした。</p>
      <button type="button" onClick={reset} className="min-h-11 rounded-md border border-slate-300 px-4">再試行</button>
    </main>
  );
}
