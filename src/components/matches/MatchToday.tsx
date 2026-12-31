"use client";

import { useEffect, useState } from "react";
import { calculateWinRate } from "@/lib/analytics";
import { dayMs, guestTodayRecord, type TodayRecord } from "@/lib/match-today";
import { formatPercent } from "@/lib/utils";
import type { Match } from "@/types/database";

type Props = { environmentId: string } & (
  | { guest: true; matches: readonly Match[] }
  | { guest: false; revision: number }
);

export function MatchToday(props: Props) {
  const { environmentId } = props;
  const guestMatches = props.guest ? props.matches : undefined;
  const revision = props.guest ? 0 : props.revision;
  const [record, setRecord] = useState<TodayRecord | null>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let current: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      clearTimeout(timer);
      current?.abort();
      const controller = current = new AbortController();
      const { signal } = controller;
      try {
        let now = Date.now();
        let next: TodayRecord;
        if (guestMatches) {
          next = guestTodayRecord(guestMatches, environmentId, new Date(now));
        } else {
          setRecord(undefined);
          const response = await fetch("/api/matches/today?environment_id=" + encodeURIComponent(environmentId),
            { cache: "no-store", signal });
          if (!response.ok) throw new Error();
          next = await response.json();
          // The signed-in day follows the server even with a skewed device clock.
          now = Date.parse(response.headers.get("date") ?? "") || Date.now();
        }
        if (signal.aborted) return;
        setRecord(next);
        const untilMidnight = Date.parse(next.dayStart) + dayMs - now;
        timer = setTimeout(refresh, Math.max(1000, untilMidnight + 100));
      } catch {
        if (!signal.aborted) setRecord(null);
      }
    }
    function resume() {
      if (document.visibilityState === "visible") void refresh();
    }
    void refresh();
    document.addEventListener("visibilitychange", resume);
    return () => {
      current?.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [environmentId, guestMatches, revision, retry]);

  return <section aria-label="本日の戦績" aria-live="polite" aria-atomic="true"
    className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-slate-50 px-3 py-2 text-sm tabular-nums">
    <h2 className="font-semibold text-ink">本日の戦績</h2>
    {record === undefined ? <span className="text-muted">集計中…</span>
      : record === null ? <button type="button" className="font-semibold text-blue-700 underline" onClick={() => setRetry(n => n + 1)}>再読み込み</button>
      : <>
        <strong>{record.wins}勝{record.total - record.wins}敗</strong>
        <span>勝率 {formatPercent(calculateWinRate(record.wins, record.total))}</span>
        {record.streak >= 2 && <span className="rounded bg-emerald-50 px-2 py-0.5 font-bold text-emerald-800">{record.streak}連勝中</span>}
      </>}
  </section>;
}
