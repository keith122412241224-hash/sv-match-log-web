import { useId, type ReactNode } from "react";

export function AnalysisBlock({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="min-w-0 rounded-md border border-slate-200 bg-white">
      <h2 id={titleId} className="border-b border-slate-200 px-4 py-3 font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}
