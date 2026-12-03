/** Visual encoding of the existing measured rate, never a matchup verdict. */
export function AnalysisRateBar({ rate, lowSample }: { rate: number | null; lowSample: boolean }) {
  const color = rate === null || lowSample || rate === 50 ? "bg-slate-400" : rate > 50 ? "bg-emerald-600" : "bg-red-500";
  return <span aria-hidden="true" className="block h-1.5 w-full overflow-hidden rounded bg-slate-200">
    {rate !== null && <span className={`block h-full rounded ${color}`} style={{ width: `${rate}%` }} />}
  </span>;
}
