"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createMatchInline } from "@/app/actions";
import type { MemberDeckState } from "@/lib/member-decks";
import { matchBuildLabel } from "@/lib/match-build";
import { Button } from "@/components/Button";
import { MATCH_SUBMISSION_EVENT, matchSubmissionPhase, readMatchSubmission, releaseMatchSubmission, submissionForm, submitMatchSubmission, type PendingMatchSubmission } from "@/lib/match-submission";
import { RESULT_LABELS, TURN_ORDER_LABELS } from "@/lib/constants";
import { validateMatchRank } from "@/lib/match-rank";
import { lastRankKey, rememberLastRank } from "@/lib/match-rank-preference";
import type { Deck, DeckArchetype, Environment, MatchResult, TurnOrder } from "@/types/database";

// Mounted outside the scheduled form so a saved request can still be recovered
// when no environment accepts new matches.
export function PendingMatchRecovery({ userId, memberDecks, environments, decks, archetypes, onSaved, recovering, startRecovery }: {
  memberDecks?: MemberDeckState;
  userId?: string; environments: Environment[]; decks: Deck[]; archetypes: DeckArchetype[];
  onSaved: (id: string, form: FormData, continuing: boolean, savedAt?: string) => Promise<void>;
  recovering: boolean;
  startRecovery: (retry: () => Promise<void>) => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<PendingMatchSubmission | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [decision, setDecision] = useState<{ id: string; status: "missing" | "conflict" } | null>(null);
  const [resending, setResending] = useState(false);
  const busy = recovering || submitting;
  const status = decision && pending?.id === decision.id ? decision.status : null;
  const [message, setMessage] = useState("");
  useEffect(() => {
    setMessage("");
    const update = () => {
      if (!userId) { setPending(null); setSubmitting(false); return; }
      const phase = matchSubmissionPhase(userId);
      setSubmitting(phase !== "idle");
      if (phase !== "idle") {
        setMessage("");
        setDecision(null);
      }
      // Persistence starts before sending for reload safety. It is not a
      // warning until the initial request ends without confirmed success.
      if (phase === "saving") { setPending(null); return; }
      try {
        setPending(readMatchSubmission(userId));
      }
      catch { setPending(null); setMessage("保存確認用の入力情報を読み取れません。別の登録を始める前に戦績を確認してください。"); }
    };
    update();
    window.addEventListener(MATCH_SUBMISSION_EVENT, update);
    window.addEventListener("pageshow", update);
    return () => { window.removeEventListener(MATCH_SUBMISSION_EVENT, update); window.removeEventListener("pageshow", update); };
  }, [userId]);
  function finish() {
    if (!pending || !status || busy || !userId) return;
    try {
      releaseMatchSubmission(userId, pending.id);
      setDecision(null);
      setMessage("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "端末の確認情報を解除できませんでした。"); }
  }

  async function recover(resend: boolean) {
    if (!pending || busy || !userId || matchSubmissionPhase(userId) !== "idle") return;
    if (resend && status !== "missing") return;
    setResending(resend);
    setMessage("");
    try {
      const form = submissionForm(pending);
      const response = await submitMatchSubmission(userId, form, createMatchInline, resend ? pending.id : undefined);
      if (response.ok) {
        const rank = validateMatchRank(pending.fields);
        if (rank.ok) rememberLastRank(lastRankKey(userId, false), rank.value);
        if (response.matchId) await onSaved(response.matchId, form, pending.nextAction === "continue", response.savedAt);
        if (pending.nextAction === "home") router.push("/");
        else router.refresh();
      } else if (response.status === "conflict" || response.status === "missing") {
        setDecision({ id: pending.id, status: response.status });
      } else setMessage(response.message ?? "保存状態を確認できませんでした。再試行してください。");
    } catch (error) { setMessage(error instanceof Error ? error.message : "保存状態を確認できませんでした。再試行してください。"); }
  }
  if (!pending && !message) return null;
  const progress = resending ? "再送中..." : "保存状態を確認中...";
  const name = (side: "my" | "opponent") => archetypes.find(row => row.id === pending?.fields[`${side}_archetype_id`])?.name
    ?? decks.find(row => row.id === pending?.fields[`${side}_deck_id`])?.name ?? "選択済みデッキ";
  return <section className="grid min-w-0 gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm" aria-label="未確認の戦績保存">
    {pending ? <>
      <p role="status" className="font-semibold">{busy ? progress : status === "conflict" ? "別の内容で保存済みです"
        : status === "missing" ? "戦績が見つかりません" : "保存結果を確認できませんでした"}</p>
      <p>{status === "conflict" ? "保存済みの内容を優先し、上書きせずに入力へ戻れます。"
        : status === "missing" ? "未保存か、保存後に削除された可能性があります。削除した戦績を再送すると再び登録されます。"
        : "入力内容を保持しています。確認だけで戦績が増えることはありません。"}</p>
      <p className="break-words">送信時の内容　{environments.find(row => row.id === pending.fields.environment_id)?.name ?? "選択済み環境"}：{name("my")}{matchBuildLabel(memberDecks, pending.fields.my_build_id ?? null)} 対 {name("opponent")}／{TURN_ORDER_LABELS[pending.fields.turn_order as TurnOrder]}／{RESULT_LABELS[pending.fields.result as MatchResult]}</p>
      {status && !busy ? <>
        <Button type="button" onClick={finish}>{status === "conflict" ? "保存済みの内容を残して入力に戻る" : "再送せず入力に戻る"}</Button>
        {status === "missing" && <Button type="button" variant="secondary" onClick={() => startRecovery(() => recover(true))}>この内容で再送</Button>}
      </> : <Button type="button" disabled={busy} onClick={() => startRecovery(() => recover(false))}>{busy ? progress : "保存状態を確認"}</Button>}
    </> : null}
    {message ? <p role="status" className="break-words">{message}</p> : null}
  </section>;
}
