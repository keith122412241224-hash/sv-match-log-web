"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/EmptyState";
import { QuickMatchForm } from "@/components/matches/QuickMatchForm";
import { EditSavedMatchButton, MatchActionsProvider } from "@/components/matches/MatchActions";
import { PendingMatchRecovery } from "@/components/matches/PendingMatchRecovery";
import { matchBuildLabel } from "@/lib/match-build";
import type { MemberDeckState } from "@/lib/member-decks";
import { useOpponentRanks } from "@/components/matches/useOpponentRanks";
import { useScheduledEnvironments } from "@/components/matches/useScheduledEnvironments";
import { correctRecentDeck, recentDeckKey, rememberRecentDeck, type DeckUse } from "@/lib/recent-match-decks";
import type { Deck, DeckArchetype, Environment } from "@/types/database";

function usedDeck(form: FormData) {
  return String(form.get("my_archetype_id") || form.get("my_deck_id") || "");
}

export function ScheduledMatchForm({ environments, serverNow, ...props }: {
  environments: Environment[];
  serverNow: number;
  decks: Deck[];
  archetypes: DeckArchetype[];
  error?: string;
  saved?: boolean;
  userId?: string;
  defaultDeckId?: string;
  memberDecks?: MemberDeckState;
}) {
  const router = useRouter();
  const [recovering, startRecovery] = useTransition();
  const [created, setCreated] = useState<{ previous?: MemberDeckState; state: MemberDeckState } | null>(null);
  const memberDecks = created && created.previous === props.memberDecks ? created.state : props.memberDecks;
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [router]);
  const enabled = useScheduledEnvironments(environments, serverNow);
  const encounterRanks = useOpponentRanks(props.archetypes.length ? enabled : []);
  const [recordRevision, refreshRecord] = useState(0);
  const historyKey = recentDeckKey(props.userId);
  const [lastSaved, setLastSaved] = useState<{ id: string; summary: string; updated: boolean; previousDecks: DeckUse[] | null } | null>(null);
  function describe(form: FormData, choices: Pick<typeof props, "decks" | "archetypes" | "memberDecks">) {
    const name = (side: "my" | "opponent") =>
      choices.archetypes.find(row => row.id === form.get(side + "_archetype_id"))?.name ??
      choices.decks.find(row => row.id === form.get(side + "_deck_id"))?.name ?? "選択済みデッキ";
    const build = matchBuildLabel(choices.memberDecks, String(form.get("my_build_id") ?? ""));
    return `${name("my")}${build} 対 ${name("opponent")} ／ ${form.get("turn_order") === "first" ? "先攻" : "後攻"} ／ ${form.get("result") === "win" ? "勝利" : "敗北"}`;
  }
  async function saved(id: string, form: FormData, continuing: boolean, savedAt?: string) {
    if (continuing) refreshRecord(n => n + 1);
    const previousDecks = savedAt ? await rememberRecentDeck(historyKey, { matchId: id, deckId: usedDeck(form), savedAt }) : null;
    if (continuing) setLastSaved({ id, summary: describe(form, { ...props, memberDecks }), updated: false, previousDecks });
  }
  const confirmation = lastSaved && <div aria-label="直前の戦績" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 sm:col-span-2">
    <div role="status" className="min-w-0 break-words">
      <p className="font-bold">{lastSaved.updated ? "戦績を更新しました" : "戦績を保存しました"}</p>
      <p>{lastSaved.summary}</p>
    </div>
    <EditSavedMatchButton matchId={lastSaved.id} />
  </div>;
  return <MatchActionsProvider onEdited={async (id, form, data) => {
    refreshRecord(n => n + 1);
    const summary = describe(form, data);
    if (lastSaved?.id === id) await correctRecentDeck(historyKey, id, usedDeck(form), lastSaved.previousDecks);
    setLastSaved(previous => previous?.id === id ? { ...previous, summary, updated: true } : previous);
  }}>
    <PendingMatchRecovery {...props} memberDecks={memberDecks} environments={environments} onSaved={saved} recovering={recovering} startRecovery={startRecovery} />
    {enabled.length ? <QuickMatchForm {...props} memberDecks={memberDecks}
      encounterRanks={encounterRanks} recordRevision={recordRevision}
      onBuildCreated={state => setCreated({ previous: props.memberDecks, state })}
      recovering={recovering} saved={props.saved && !lastSaved} environments={enabled}
      onSaveStart={() => setLastSaved(null)} onSaved={saved} confirmation={confirmation} /> : <>
      <EmptyState
        title="入力できる環境がありません"
        description="手動許可と入力可能期間の両方を満たす環境がありません。予約された開始日時に自動で更新されます。"
        href="/admin"
        action="管理画面へ"
      />
      {confirmation}
    </>}
  </MatchActionsProvider>;
}
