"use client";

import { Loader2, Save } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import type { FormEvent, ReactNode } from "react";
import { createMatch, createMatchInline } from "@/app/actions";
import { MATCH_SUBMISSION_EVENT, isMatchSubmitting, readMatchSubmission, submitMatchSubmission } from "@/lib/match-submission";
import type { MemberDeckState } from "@/lib/member-decks";
import { matchBuildChoice } from "@/lib/match-build";
import { MatchBuildField } from "@/components/matches/MatchBuildField";
import { RankFields } from "@/components/matches/RankFields";
import { SaveToast, type SaveNotification } from "@/components/SaveToast";
import { lastRankKey, readLastRank, rememberLastRank } from "@/lib/match-rank-preference";
import { safeGetItem, safeSetItem } from "@/lib/browser-preferences";
import { recentDeckKey, recentDeckIds, rememberRecentDeck } from "@/lib/recent-match-decks";
import { EMPTY_RANK, validateMatchRank, type MatchRank } from "@/lib/match-rank";
import type { MatchEditData, MatchMutationResult } from "@/lib/match-edit";
import { Button } from "@/components/Button";
import { notifyNavigationStart } from "@/components/GlobalPendingIndicator";
import { MatchToday } from "@/components/matches/MatchToday";
import type { PublicRank } from "@/lib/public-meta";
import { DeckSelectDialog } from "@/components/DeckSelectDialog";
import { RESULT_LABELS, SHADOWVERSE_CLASSES, TURN_ORDER_LABELS } from "@/lib/constants";
import { cn, getMostRecentlyCreatedId } from "@/lib/utils";
import type { Deck, DeckArchetype, Environment, Match, MatchResult, TurnOrder } from "@/types/database";

const LAST_MY_CHOICE_KEY = "svml:last-my-choice-id";

type DeckChoice = {
  id: string;
  name: string;
  class_name: string;
  source: "deck" | "archetype";
};

export type GuestMatchDraft = MatchRank & {
  environment_id: string;
  my_deck_id: string;
  opponent_deck_id: string;
  my_archetype_id: string | null;
  opponent_archetype_id: string | null;
  turn_order: TurnOrder;
  result: MatchResult;
  played_at: string;
};

export function QuickMatchForm({
  decks,
  environments,
  archetypes = [],
  saved,
  error,
  guest = false,
  guestMatches,
  encounterRanks,
  recordRevision = 0,
  recovering = false,
  userId,
  defaultDeckId,
  memberDecks,
  onBuildCreated,
  onGuestSubmit,
  onSaveStart,
  onSaved,
  confirmation,
  initialMatch,
  onEditSubmit,
  onCancel,
  onPendingChange
}: {
  decks: Deck[];
  environments: Environment[];
  archetypes?: DeckArchetype[];
  saved?: boolean;
  error?: string;
  guest?: boolean;
  guestMatches?: readonly Match[];
  encounterRanks?: readonly PublicRank[];
  recordRevision?: number;
  recovering?: boolean;
  userId?: string;
  defaultDeckId?: string;
  memberDecks?: MemberDeckState;
  onBuildCreated?: (state: MemberDeckState) => void;
  onGuestSubmit?: (match: GuestMatchDraft) => MatchMutationResult | Promise<MatchMutationResult>;
  onSaveStart?: () => void;
  onSaved?: (id: string, form: FormData, continuing: boolean, savedAt?: string) => Promise<void>;
  confirmation?: ReactNode;
  initialMatch?: MatchEditData["match"];
  onEditSubmit?: (form: FormData, draft: GuestMatchDraft) => Promise<MatchMutationResult>;
  onCancel?: () => void;
  onPendingChange?: (pending: boolean) => void;
}) {
  const router = useRouter();
  const [isNavigating, startNavigation] = useTransition();
  const myChoices: DeckChoice[] = useMemo(() => {
    if (archetypes.length > 0) {
      const choices: DeckChoice[] = archetypes.map((archetype) => ({
        id: archetype.id,
        name: archetype.name,
        class_name: archetype.class_name,
        source: "archetype"
      }));
      const legacy = initialMatch && !initialMatch.my_archetype_id ? decks.find(deck => deck.id === initialMatch.my_deck_id) : null;
      if (legacy) choices.push({ ...legacy, source: "deck" });
      if (initialMatch && !choices.some(choice => choice.id === (initialMatch.my_archetype_id ?? initialMatch.my_deck_id))) {
        choices.push({ id: initialMatch.my_archetype_id ?? initialMatch.my_deck_id, name: "元の使用デッキ（現在選択肢なし）", class_name: "", source: initialMatch.my_archetype_id ? "archetype" : "deck" });
      }
      return choices;
    }

    const choices: DeckChoice[] = decks.map((deck) => ({ id: deck.id, name: deck.name, class_name: deck.class_name, source: deck.id === initialMatch?.my_archetype_id ? "archetype" : "deck" }));
    if (initialMatch && !choices.some(choice => choice.id === (initialMatch.my_archetype_id ?? initialMatch.my_deck_id))) {
      choices.push({ id: initialMatch.my_archetype_id ?? initialMatch.my_deck_id, name: "元の使用デッキ（現在選択肢なし）", class_name: "", source: initialMatch.my_archetype_id ? "archetype" : "deck" });
    }
    return choices;
  }, [archetypes, decks, initialMatch]);

  const [myChoiceId, setMyChoiceId] = useState(initialMatch ? initialMatch.my_archetype_id ?? initialMatch.my_deck_id : defaultDeckId ?? myChoices[0]?.id ?? "");
  const [buildDrafts, setBuildDrafts] = useState<Record<string, string>>({});
  const [opponentDeckId, setOpponentDeckId] = useState(initialMatch?.opponent_deck_id ?? decks[0]?.id ?? "");
  const [opponentArchetypeId, setOpponentArchetypeId] = useState(initialMatch ? initialMatch.opponent_archetype_id ?? "" : archetypes[0]?.id ?? "");
  const [opponentClass, setOpponentClass] = useState((initialMatch ? archetypes.find(row => row.id === initialMatch.opponent_archetype_id)?.class_name : archetypes[0]?.class_name) ?? SHADOWVERSE_CLASSES[0]);
  const [turnOrder, setTurnOrder] = useState<TurnOrder>(initialMatch?.turn_order ?? "first");
  const [result, setResult] = useState<MatchResult>(initialMatch?.result ?? "win");
  // New entries follow the server's input-enabled environments, never a device preference.
  // Edits retain the recorded environment even when a newer environment is available.
  const environmentId = initialMatch?.environment_id ?? getMostRecentlyCreatedId(environments);
  const environment = environments.find(row => row.id === environmentId);
  // Input candidates already use server time. Do not recheck their window with
  // the device clock: authenticated saves/edits are validated by the server,
  // and Guest edits are checked against the scheduled parent's candidates.
  const [rank, setRank] = useState<MatchRank>(initialMatch ? { rank_tier: initialMatch.rank_tier ?? null, master_group: initialMatch.master_group ?? null, grandmaster_rating: initialMatch.grandmaster_rating ?? null } : { ...EMPTY_RANK });
  const [saveState, setSaveState] = useState<"idle" | "saved" | "error">("idle");
  const [saveMessage, setSaveMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const saving = useRef(false);
  const notificationId = useRef(0);
  const [notification, setNotification] = useState<SaveNotification | null>(null);
  const dismissNotification = useCallback(() => setNotification(null), []);
  // Recovery can submit outside this form. Clear the old error when it starts
  // so a confirmed retry does not leave a contradictory failure notification.
  useEffect(() => {
    if (guest || initialMatch || !userId) return;
    const update = () => {
      // An explicit dismissal also ends the warning without a new request.
      if (!isMatchSubmitting(userId)) {
        try { if (readMatchSubmission(userId)) return; }
        catch { return; }
      }
      setSaveState("idle");
      setSaveMessage("");
      dismissNotification();
    };
    window.addEventListener(MATCH_SUBMISSION_EVENT, update);
    return () => window.removeEventListener(MATCH_SUBMISSION_EVENT, update);
  }, [guest, initialMatch, userId, dismissNotification]);
  const rankKey = lastRankKey(userId, guest);
  const historyKey = recentDeckKey(userId, guest);
  useEffect(() => { if (!initialMatch) setRank(readLastRank(rankKey)); }, [rankKey, initialMatch]);
  function notify(kind: SaveNotification["kind"]) {
    setNotification({ id: ++notificationId.current, kind });
  }

  const restoredChoice = useRef(false);
  useEffect(() => {
    if (initialMatch) return;
    // A link from My Decks selects once. Refreshes (including after a build
    // was created) must not reset the user's subsequent deck choice.
    const stored = (!restoredChoice.current && defaultDeckId) || safeGetItem(LAST_MY_CHOICE_KEY);
    restoredChoice.current = true;
    if (stored && myChoices.some((choice) => choice.id === stored)) {
      setMyChoiceId(stored);
    } else if (myChoices[0]) {
      setMyChoiceId(myChoices[0].id);
    }
  }, [myChoices, initialMatch, defaultDeckId]);

  useEffect(() => {
    if (myChoiceId && !initialMatch) {
      safeSetItem(LAST_MY_CHOICE_KEY, myChoiceId);
    }
  }, [myChoiceId, initialMatch]);

  const selectedMyChoice = useMemo(() => myChoices.find((choice) => choice.id === myChoiceId), [myChoices, myChoiceId]);
  const builds = !guest && selectedMyChoice?.source === "archetype" && memberDecks && !memberDecks.unavailable
    ? matchBuildChoice(memberDecks, myChoiceId, buildDrafts[myChoiceId], initialMatch)
    : null;
  const classArchetypes = useMemo(
    () => archetypes.filter((archetype) => archetype.class_name === opponentClass),
    [archetypes, opponentClass]
  );
  const usesArchetypes = archetypes.length > 0 || Boolean(initialMatch?.opponent_archetype_id);
  const selectedOpponentDeckId = usesArchetypes
    ? opponentArchetypeId || (initialMatch && !initialMatch.opponent_archetype_id ? opponentDeckId : "")
    : opponentDeckId;

  useEffect(() => {
    if (!usesArchetypes || (initialMatch && opponentArchetypeId === (initialMatch.opponent_archetype_id ?? "")
      && !archetypes.some(row => row.id === opponentArchetypeId))) {
      return;
    }

    if (!classArchetypes.some((archetype) => archetype.id === opponentArchetypeId)) {
      setOpponentArchetypeId(classArchetypes[0]?.id ?? "");
    }
  }, [archetypes, classArchetypes, opponentArchetypeId, usesArchetypes, initialMatch]);

  const opponentChoices: DeckChoice[] = useMemo(() => {
    const choices: DeckChoice[] = usesArchetypes
      ? archetypes.map(row => ({ ...row, source: "archetype" }))
      : decks.map(row => ({ ...row, source: "deck" }));
    if (initialMatch) {
      const originalId = initialMatch.opponent_archetype_id ?? initialMatch.opponent_deck_id;
      if (!choices.some(row => row.id === originalId)) {
        const legacy = !initialMatch.opponent_archetype_id ? decks.find(row => row.id === originalId) : undefined;
        choices.push({ id: originalId, name: legacy?.name ?? "元の相手デッキ（現在選択肢なし）", class_name: legacy?.class_name ?? "", source: initialMatch.opponent_archetype_id ? "archetype" : "deck" });
      }
    }
    return choices;
  }, [archetypes, decks, initialMatch, usesArchetypes]);

  const restoredUser = useRef<string | null>(null);
  useEffect(() => {
    if (guest || initialMatch || !userId || restoredUser.current === userId) return;
    restoredUser.current = userId;
    try {
      const pending = readMatchSubmission(userId);
      if (!pending) return;
      const f = pending.fields;
      setMyChoiceId(f.my_archetype_id || f.my_deck_id);
      if (f.my_archetype_id) setBuildDrafts({ [f.my_archetype_id]: f.my_build_id ?? "" });
      setOpponentDeckId(f.opponent_deck_id);
      setOpponentArchetypeId(f.opponent_archetype_id);
      const opponent = archetypes.find(row => row.id === f.opponent_archetype_id);
      if (opponent) setOpponentClass(opponent.class_name);
      // PendingMatchRecovery checks the original submission separately.
      setTurnOrder(f.turn_order as TurnOrder);
      setResult(f.result as MatchResult);
      const parsed = validateMatchRank(f);
      if (parsed.ok) setRank(parsed.value);
    } catch { /* The submission path fails closed if storage is unreadable. */ }
  }, [archetypes, guest, initialMatch, userId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (event.currentTarget.querySelector("dialog[open]")) { event.preventDefault(); return; }
    if (initialMatch) {
      event.preventDefault();
      if (saving.current) return;
      const parsedRank = validateMatchRank(rank);
      if (!selectedMyChoice || !selectedOpponentDeckId || !parsedRank.ok || !environment) {
        setSaveState("error");
        setSaveMessage(!parsedRank.ok ? parsedRank.message : "入力内容と環境の入力可能期間を確認してください。");
        return;
      }
      saving.current = true;
      setIsSaving(true);
      onPendingChange?.(true);
      setSaveState("idle");
      try {
        const response = await onEditSubmit?.(new FormData(event.currentTarget), {
          ...parsedRank.value, environment_id: environmentId,
          my_deck_id: selectedMyChoice.id, opponent_deck_id: selectedOpponentDeckId,
          my_archetype_id: selectedMyChoice.source === "archetype" ? selectedMyChoice.id : null,
          opponent_archetype_id: usesArchetypes ? opponentArchetypeId || null : null,
          turn_order: turnOrder, result, played_at: initialMatch.played_at
        });
        if (!response?.ok) {
          setSaveState("error");
          setSaveMessage(response?.message ?? "変更を保存できませんでした。");
        }
      } catch {
        setSaveState("error");
        setSaveMessage("変更を保存できませんでした。入力内容は保持しています。");
      } finally {
        saving.current = false;
        setIsSaving(false);
        onPendingChange?.(false);
      }
      return;
    }
    if (!guest) {
      const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;

      event.preventDefault();
      if (saving.current || isNavigating || recovering) return;
      saving.current = true;
      onSaveStart?.();
      const nextAction = submitter?.value === "continue" ? "continue" : "home";
      setIsSaving(true);
      setSaveState("idle");
      setSaveMessage("");
      dismissNotification();

      try {
        const formData = new FormData(event.currentTarget);
        formData.set("environment_id", environmentId);
        formData.set("next_action", nextAction);
        const submittedRank = validateMatchRank({ rank_tier: formData.get("rank_tier"), master_group: formData.get("master_group"), grandmaster_rating: formData.get("grandmaster_rating") });
        if (!submittedRank.ok) throw Error(submittedRank.message);
        if (!environment) throw Error("環境を取得できません。画面を更新してください。");
        if (!selectedMyChoice || !selectedOpponentDeckId) throw Error("デッキを選択してください。");
        if (userId && readMatchSubmission(userId)) {
          throw Error("未確認の保存があります。画面上部で保存状態を確認してから、次の戦績を登録してください。");
        }
        const response = await submitMatchSubmission(userId, formData, createMatchInline);

        if (response.ok) {
          if (submittedRank.ok) rememberLastRank(rankKey, submittedRank.value);
          if (response.matchId) await onSaved?.(response.matchId, formData, nextAction === "continue", response.savedAt);
          if (nextAction === "home" || !response.matchId || !onSaved) notify("success");
          if (nextAction === "home") {
            notifyNavigationStart("/");
            startNavigation(() => router.push("/"));
          } else {
            setSaveState("saved");
          }
        } else {
          setSaveState("error");
          setSaveMessage(response.message ?? "保存結果を確認できませんでした。");
          if (response.status === "rejected") notify("error");
        }
      } catch (error) {
        setSaveState("error");
        setSaveMessage(error instanceof Error ? error.message : "保存状態を確認できませんでした。同じ入力で再試行してください。");
        // A lost response may already be committed. Keep the inline detail and
        // recovery guidance without the Toast's definitive "save failed" claim.
      } finally {
        setIsSaving(false);
        saving.current = false;
      }

      return;
    }

    event.preventDefault();
    if (saving.current) return;
    if (!environment) {
      setSaveState("error");
      setSaveMessage("環境を取得できません。画面を更新してください。");
      return;
    }
    if (!selectedMyChoice || !environmentId || !selectedOpponentDeckId) {
      return;
    }

    const rankResult = validateMatchRank(rank);
    if (!rankResult.ok) {
      setSaveState("error");
      setSaveMessage(rankResult.message);
      notify("error");
      return;
    }
    saving.current = true;
    setIsSaving(true);
    try {
      setSaveState("idle");
      const response = await onGuestSubmit?.({
        ...rankResult.value,
        environment_id: environmentId,
        my_deck_id: selectedMyChoice.id,
        opponent_deck_id: selectedOpponentDeckId,
        my_archetype_id: selectedMyChoice.id,
        opponent_archetype_id: usesArchetypes ? selectedOpponentDeckId : null,
        turn_order: turnOrder,
        result,
        played_at: new Date().toISOString()
      });
      if (response?.ok) {
        await rememberRecentDeck(historyKey, { matchId: null, deckId: selectedMyChoice.id, savedAt: new Date().toISOString() });
        rememberLastRank(rankKey, rankResult.value);
        setSaveState("saved");
        setSaveMessage("");
        notify("success");
      } else {
        setSaveState("error");
        setSaveMessage(response?.message ?? "端末に保存できませんでした。");
        notify("error");
      }
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return (
    <form
      action={guest || initialMatch ? undefined : createMatch}
      className="grid gap-4 rounded-md border border-slate-200 bg-white p-4"
      onSubmit={handleSubmit}
    >
      <SaveToast notification={notification} onDismiss={dismissNotification} />
      <fieldset disabled={Boolean(initialMatch) && isSaving} className="grid min-w-0 gap-4">
      {initialMatch && !environment?.allow_match_input ? (
        <p className="rounded bg-amber-50 p-3 text-sm text-amber-950">この戦績の環境は現在入力停止中です。環境を変更せずに保存するには、管理者による入力再開が必要です。</p>
      ) : null}
      {(saved || guest) && !initialMatch ? (
        <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">
          {guest ? "ゲスト体験中です。入力操作だけ確認できます。" : "保存しました。続けて入力できます。"}
        </p>
      ) : null}
      {error || saveState === "error" ? (
        <p role="alert" className="break-words rounded-md bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">
          {saveState === "error" ? saveMessage : error}
        </p>
      ) : null}

      {selectedMyChoice?.source === "deck" ? (
        <input name="my_deck_id" type="hidden" value={selectedMyChoice.id} />
      ) : (
        <input name="my_archetype_id" type="hidden" value={selectedMyChoice?.id ?? ""} />
      )}

      <div className="grid min-w-0 gap-1 text-sm">
        <span className="font-semibold text-ink">環境</span>
        <p className="break-words text-ink" role="status" aria-label="環境">{environment?.name ?? "環境を取得できません。画面を更新してください。"}</p>
        <input name="environment_id" type="hidden" value={environmentId} />
      </div>

      {!initialMatch && environment && (guest
        ? guestMatches && <MatchToday key={environmentId} guest matches={guestMatches} environmentId={environmentId} />
        : userId && <MatchToday key={environmentId} guest={false} revision={recordRevision} environmentId={environmentId} />)}

      <DeckSelectDialog label="使用デッキ" decks={myChoices} value={myChoiceId} onChange={setMyChoiceId}
        favoriteIds={!guest ? memberDecks?.favorites : undefined}
        getRecentIds={!initialMatch && historyKey ? () => recentDeckIds(historyKey) : undefined} />
      {!guest && memberDecks?.unavailable && <p role="status" className="text-sm text-amber-900">
        構築を取得できませんでした。{initialMatch && myChoiceId === initialMatch.my_archetype_id
          ? "当時の構築を維持します。" : "このまま保存すると構築指定なしになります。"}
      </p>}
      {builds && selectedMyChoice && <MatchBuildField key={myChoiceId} deckId={myChoiceId} deckName={selectedMyChoice.name}
        disabled={isSaving || isNavigating || recovering} choice={builds}
        onChange={id => setBuildDrafts(current => ({ ...current, [myChoiceId]: id }))}
        onCreated={initialMatch ? undefined : onBuildCreated} />}

      {usesArchetypes ? <>
        <input name="opponent_archetype_id" type="hidden" value={opponentArchetypeId} />
        {initialMatch && !initialMatch.opponent_archetype_id && !opponentArchetypeId ? <input name="opponent_deck_id" type="hidden" value={opponentDeckId} /> : null}
      </> : <input name="opponent_deck_id" type="hidden" value={opponentDeckId} />}
      <DeckSelectDialog label="相手デッキ" encounterRanks={encounterRanks} decks={opponentChoices} value={selectedOpponentDeckId} onChange={id => {
        const choice = opponentChoices.find(row => row.id === id);
        if (!choice) return;
        if (choice.source === "archetype") {
          setOpponentClass(choice.class_name);
          setOpponentArchetypeId(id);
        } else {
          setOpponentDeckId(id);
          setOpponentArchetypeId("");
        }
      }} />

      <section className="grid gap-2">
        <div className="text-sm font-semibold text-ink">先攻/後攻</div>
        <input name="turn_order" type="hidden" value={turnOrder} />
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(TURN_ORDER_LABELS).map(([value, label]) => (
            <button
              className={cn("min-h-12 rounded-md border text-sm font-bold", turnOrder === value ? "border-ink bg-ink text-white" : "border-slate-300 bg-white text-ink")}
              key={value}
              onClick={() => setTurnOrder(value as TurnOrder)}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="grid gap-2">
        <div className="text-sm font-semibold text-ink">勝敗</div>
        <input name="result" type="hidden" value={result} />
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(RESULT_LABELS).map(([value, label]) => (
            <button
              className={cn(
                "min-h-12 rounded-md border text-sm font-bold",
                result === value && value === "win" && "border-emerald-700 bg-emerald-700 text-white",
                result === value && value === "lose" && "border-red-700 bg-red-700 text-white",
                result !== value && "border-slate-300 bg-white text-ink"
              )}
              key={value}
              onClick={() => setResult(value as MatchResult)}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <RankFields value={rank} onChange={setRank} disabled={isSaving || isNavigating} />

      <div className="grid gap-2 sm:grid-cols-2">
        {initialMatch ? <>
          <Button type="submit" disabled={isSaving || !environment}>{isSaving ? "保存中..." : "変更を保存"}</Button>
          <Button type="button" variant="secondary" disabled={isSaving} onClick={onCancel}>編集をキャンセル</Button>
          <p role="status" className="text-sm text-muted sm:col-span-2">{isSaving ? "戦績を保存しています。" : ""}</p>
        </> : <MatchSubmitButtons guest={guest} unavailable={!environment} pendingOverride={isSaving || isNavigating || recovering} confirmation={confirmation} />}
      </div>
      </fieldset>
    </form>
  );
}

function MatchSubmitButtons({ guest, unavailable = false, pendingOverride = false, confirmation }: { guest: boolean; unavailable?: boolean; pendingOverride?: boolean; confirmation?: ReactNode }) {
  const { pending } = useFormStatus();
  const isPending = pending || pendingOverride;

  return (
    <>
      <Button disabled={unavailable} aria-disabled={isPending} onClick={event => { if (isPending) event.preventDefault(); }} name="next_action" type="submit" value="continue">
        {isPending ? <Loader2 className="animate-spin" size={17} aria-hidden="true" /> : <Save size={17} aria-hidden="true" />}
        {isPending ? "保存中..." : guest ? "入力を試す" : "保存して続ける"}
      </Button>
      <Button
        disabled={unavailable}
        aria-disabled={isPending}
        className={guest ? "hidden" : undefined}
        onClick={event => { if (isPending) event.preventDefault(); }}
        name="next_action"
        type="submit"
        value="home"
        variant="secondary"
      >
        {isPending ? "保存中..." : "保存してホームへ"}
      </Button>
      {!isPending && confirmation ? confirmation : <p aria-live="polite" className="min-h-16 rounded-md px-3 py-2 text-sm font-semibold text-muted sm:col-span-2">
        {isPending ? "戦績を保存しています。完了するまでこのままお待ちください。" : ""}
      </p>}
    </>
  );
}
