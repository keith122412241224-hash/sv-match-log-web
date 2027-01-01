"use server";

import { revalidatePath } from "next/cache";
import { currentDeckName, withCurrentDeckName } from "@/lib/deck-names";
import { isOtherDeck } from "@/lib/other-decks";
import { isDeckUuid } from "@/lib/member-decks";
import { getMemberDeckState, readMatchBuild } from "@/lib/member-decks-server";
import { MATCH_REQUEST_ID, matchesRequest, type MatchSubmissionIntent } from "@/lib/match-request";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { authSiteOrigin } from "@/lib/auth-config";
import { isEnvironmentInputEnabled as isInputOpen } from "@/lib/environment-input";
import { validateMatchRank } from "@/lib/match-rank";
import { firstImportableBatch, type GuestImportResult, type StoredGuestMatch } from "@/lib/guest-storage";
import type { Database, MatchResult, TurnOrder } from "@/types/database";
import type { MatchEditData, MatchMutationResult } from "@/lib/match-edit";

type CreateMatchResult = {
  ok: boolean;
  matchId?: string;
  savedAt?: string;
  message?: string;
  status?: "inserted" | "replayed" | "conflict" | "error" | "rejected" | "missing";
};

export async function signInWithPassword(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const supabase = await createSupabaseServerClient();

  if (!email || !password) {
    redirect(`/login?message=${encodeURIComponent("メールアドレスとパスワードを入力してください")}`);
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    redirect(`/login?message=${encodeURIComponent(error.message)}`);
  }

  redirect("/");
}

export async function signUpWithPassword(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const supabase = await createSupabaseServerClient();
  const siteUrl = authSiteOrigin();

  if (!email || password.length < 6) {
    redirect(`/login?mode=signup&message=${encodeURIComponent("メールアドレスと6文字以上のパスワードを入力してください")}`);
  }

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${siteUrl}/auth/confirm`
    }
  });

  if (error && error.code !== "user_already_exists" && error.code !== "email_exists") {
    redirect(`/login?mode=signup&message=${encodeURIComponent(error.message)}`);
  }

  redirect("/login?notice=confirm-email");
}

export async function sendPasswordReset(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const supabase = await createSupabaseServerClient();
  const siteUrl = authSiteOrigin();

  if (!email) {
    redirect(`/login?mode=reset&message=${encodeURIComponent("メールアドレスを入力してください")}`);
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/auth/confirm?next=/auth/reset-password`
  });

  if (error) {
    redirect(`/login?mode=reset&message=${encodeURIComponent(error.message)}`);
  }

  redirect(`/login?message=${encodeURIComponent("パスワード再設定メールを送信しました")}`);
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const supabase = await createSupabaseServerClient();

  if (password.length < 6) {
    redirect(`/auth/reset-password?message=${encodeURIComponent("6文字以上のパスワードを入力してください")}`);
  }

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    redirect(`/auth/reset-password?message=${encodeURIComponent(error.message)}`);
  }

  redirect("/");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function createDeck(formData: FormData) {
  const supabase = await requireAdminClient();
  const user = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  const className = String(formData.get("class_name") ?? "").trim();
  const sortOrder = Number(formData.get("sort_order") ?? 0);

  if (!name || !className) {
    return;
  }

  await supabase.from("decks").insert({
    user_id: user.id,
    name,
    class_name: className,
    deck_type: "my_deck",
    sort_order: Number.isFinite(sortOrder) ? sortOrder : 0
  });

  revalidateDeckPaths();
}

export async function updateDeck(formData: FormData) {
  const supabase = await requireAdminClient();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const className = String(formData.get("class_name") ?? "").trim();
  const sortOrder = Number(formData.get("sort_order") ?? 0);

  if (!id || !name || !className) {
    return;
  }

  await supabase
    .from("decks")
    .update({ name, class_name: className, sort_order: Number.isFinite(sortOrder) ? sortOrder : 0 })
    .eq("id", id);

  revalidateDeckPaths();
}

export async function deleteDeck(id: string) {
  const supabase = await requireAdminClient();
  const deckId = String(id ?? "");

  if (!deckId) {
    return;
  }

  await supabase.from("decks").delete().eq("id", deckId);
  revalidateDeckPaths();
}

export async function createMatch(formData: FormData) {
  const result = await saveMatchFromForm(formData, { revalidate: true });
  const nextAction = String(formData.get("next_action") ?? "home");

  if (!result.ok) {
    redirect(`/matches?error=${encodeURIComponent(result.message ?? "保存できませんでした。")}`);
  }

  if (nextAction === "continue") {
    redirect("/matches?saved=1");
  }

  redirect("/");
}

export async function createMatchInline(formData: FormData, intent?: MatchSubmissionIntent): Promise<CreateMatchResult> {
  // Preserve the existing home-save cache invalidation before client navigation.
  return saveMatchFromForm(formData, { revalidate: formData.get("next_action") === "home", intent });
}

export async function getMatchForEdit(id: string): Promise<{ data?: MatchEditData; message?: string }> {
  if (typeof id !== "string" || !id) return { message: "戦績を指定してください。" };
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { message: "ログインし直してください。" };
  const { data: match, error } = await supabase.from("matches").select("*")
    .eq("id", id).eq("user_id", user.id).maybeSingle();
  if (error || !match) return { message: "戦績が見つからないか、操作する権限がありません。" };
  const [decks, archetypes, environments, memberDecks, buildId] = await Promise.all([
    supabase.from("decks").select("*").eq("user_id", user.id).order("sort_order"),
    supabase.from("deck_archetypes").select("*").order("sort_order"),
    supabase.from("environments").select("*").order("created_at"),
    getMemberDeckState(false),
    readMatchBuild(match.id).catch(() => undefined)
  ]);
  if (decks.error || archetypes.error || environments.error || buildId === undefined) return { message: "編集用データを取得できませんでした。" };
  return { data: { match: { ...match, my_build_id: buildId }, memberDecks, decks: (decks.data ?? []).map(withCurrentDeckName), environments: environments.data ?? [],
    archetypes: (archetypes.data ?? []).filter(row => row.is_active || row.id === match.my_archetype_id || row.id === match.opponent_archetype_id) } };
}

export async function updateMatchInline(id: string, formData: FormData): Promise<MatchMutationResult> {
  if (typeof id !== "string" || !id) return { ok: false, message: "戦績を指定してください。" };
  return saveMatchFromForm(formData, { revalidate: true, matchId: id });
}

export async function deleteMatchInline(id: string): Promise<MatchMutationResult> {
  if (typeof id !== "string" || !id) return { ok: false, message: "戦績を指定してください。" };
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "ログインし直してください。" };
  const { data, error } = await supabase.from("matches").delete()
    .eq("id", id).eq("user_id", user.id).select("id").maybeSingle();
  if (error || !data) return { ok: false, message: "削除できませんでした。戦績が存在し、操作する権限があるか確認してください。" };
  revalidateMatchDerivedPaths();
  revalidatePath("/environment");
  revalidatePath("/admin/weekly-report");
  revalidatePath("/admin/obs/environment");
  return { ok: true };
}

export async function importGuestMatches(formData: FormData): Promise<GuestImportResult> {
  const supabase = await createSupabaseServerClient();
  const user = await requireUser();
  const raw = String(formData.get("guest_matches_json") ?? "");
  const owner = formData.get("guest_import_owner");
  if (owner !== null && owner !== user.id) {
    return { ok: false, importedIds: [], message: "ログイン中のアカウントが変わりました。ホームを再読み込みしてください。" };
  }
  return firstImportableBatch(parseGuestMatches(raw), batch => importGuestBatch(supabase, user.id, batch));
}

async function importGuestBatch(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  candidates: StoredGuestMatch[]
): Promise<GuestImportResult> {
  const drafts = candidates.filter(draft => validateMatchRank(draft).ok);
  const invalidRankCount = candidates.length - drafts.length;

  if (drafts.length === 0) {
    return { ok: false, skipped: true, importedIds: [], message: invalidRankCount ? "ランク情報が不正なため取り込めません。端末の戦績は保持しています。" : "取り込める戦績がありません。端末の戦績は保持しています。" };
  }

  // Replays are readable even after the environment closes. Always scope this
  // lookup explicitly to the session owner (admins can SELECT other users).
  const { data: existing, error: existingError } = await supabase.from("matches")
    .select("*").eq("user_id", userId).in("guest_import_id", drafts.map(draft => draft.local_id!));
  if (existingError || !existing) return { ok: false, importedIds: [], message: "取り込み済み戦績を確認できませんでした。端末の戦績は保持しています。" };
  const existingById = new Map((existing ?? []).map(row => [row.guest_import_id, row]));
  const importedIds = drafts.filter(draft => {
    const saved = existingById.get(draft.local_id!);
    return saved && isSameGuestImport(saved, draft);
  }).map(draft => draft.local_id!);
  const pendingDrafts = drafts.filter(draft => !existingById.has(draft.local_id!));
  let conflictCount = drafts.length - pendingDrafts.length - importedIds.length;
  let insertedCount = 0;
  const finish = (): GuestImportResult => {
    if (importedIds.length) {
      revalidateMatchDerivedPaths();
      revalidatePath("/environment");
      revalidatePath("/admin/weekly-report");
      revalidatePath("/admin/obs/environment");
    }
    return {
      ok: importedIds.length > 0, importedIds, ...(importedIds.length ? {} : { skipped: true }),
      message: `${insertedCount}件を新規保存しました。${importedIds.length - insertedCount}件は取り込み済みです。未保存の戦績は端末に保持しています。${conflictCount ? ` 保存済みと内容が異なる${conflictCount}件は取り込んでいません。ホームの戦績と端末データを確認してください。` : ""}${invalidRankCount ? ` ランク情報が不正な${invalidRankCount}件は取り込んでいません。` : ""}`
    };
  };
  if (!pendingDrafts.length) return finish();

  const rows: Database["public"]["Tables"]["matches"]["Insert"][] = [];
  const environmentIds = Array.from(new Set(pendingDrafts.map((draft) => draft.environment_id).filter(Boolean)));
  const { data: inputEnabledEnvironments, error: environmentError } = await supabase
    .from("environments")
    .select("id, allow_match_input, match_input_start_at, match_input_end_at")
    .in("id", environmentIds)
    .eq("allow_match_input", true);
  if (environmentError || !inputEnabledEnvironments) return { ok: false, importedIds: [], message: "環境を確認できませんでした。端末の戦績は保持しています。" };
  const inputEnabledEnvironmentIds = new Set((inputEnabledEnvironments ?? []).filter(environment => isInputOpen(environment)).map((environment) => environment.id));
  const openDrafts = pendingDrafts.filter(draft => inputEnabledEnvironmentIds.has(draft.environment_id));
  const { deckIds: archetypeDecks, failed } = await ensureCompatDecksForGuestImport(
    supabase, userId,
    openDrafts.flatMap((draft) => [draft.my_archetype_id, draft.opponent_archetype_id].filter((id): id is string => Boolean(id)))
  );

  for (const draft of openDrafts) {
    const rank = validateMatchRank(draft);
    if (!rank.ok) continue;
    let myDeckId = draft.my_deck_id;
    let opponentDeckId = draft.opponent_deck_id;
    const myArchetypeId = draft.my_archetype_id ?? "";
    const opponentArchetypeId = draft.opponent_archetype_id ?? "";

    if (myArchetypeId) {
      myDeckId = archetypeDecks.get(myArchetypeId) ?? "";
    }

    if (opponentArchetypeId) {
      opponentDeckId = archetypeDecks.get(opponentArchetypeId) ?? "";
    }

    if (!myDeckId || !opponentDeckId) continue;

    rows.push({
      ...rank.value,
      user_id: userId,
      guest_import_id: draft.local_id!,
      environment_id: draft.environment_id,
      my_deck_id: myDeckId,
      opponent_deck_id: opponentDeckId,
      my_archetype_id: myArchetypeId || null,
      opponent_archetype_id: opponentArchetypeId || null,
      turn_order: draft.turn_order,
      result: draft.result,
      played_at: toValidIsoString(draft.played_at)!
    });
  }

  if (rows.length === 0) {
    if (failed && !importedIds.length) {
      return { ok: false, importedIds: [], message: "デッキ情報を確認できませんでした。端末の戦績は保持しています。" };
    }
    if (importedIds.length || conflictCount) return finish();
    return { ok: false, skipped: true, importedIds: [], message: "入力停止中の環境、またはデッキ情報の問題で取り込めません。端末の戦績は保持しています。" };
  }

  const now = Date.now();
  const stillEnabled = new Set((inputEnabledEnvironments ?? []).filter(environment => isInputOpen(environment, now)).map(environment => environment.id));
  const currentRows = rows.filter(row => stillEnabled.has(row.environment_id));
  if (!currentRows.length) return importedIds.length ? finish() : { ok: false, skipped: true, importedIds: [], message: "入力可能期間が終了しました。端末の戦績は保持しています。" };
  // The unique index, not the pre-read, arbitrates simultaneous requests.
  // DO NOTHING never overwrites an existing match or its owner.
  const { data: inserted, error } = await supabase.from("matches")
    .upsert(currentRows, { onConflict: "user_id,guest_import_id", ignoreDuplicates: true }).select("*");

  if (error) {
    return { ok: false, importedIds: [], message: "取り込みに失敗しました。端末の戦績は保持しています。" };
  }

  if (!inserted) return { ok: false, importedIds: [], message: "取り込み結果を確認できませんでした。端末の戦績は保持しています。" };
  insertedCount = inserted.length;
  importedIds.push(...inserted.map(row => row.guest_import_id!));
  const insertedIds = new Set(inserted.map(row => row.guest_import_id));
  const racedIds = currentRows.map(row => row.guest_import_id!).filter(id => !insertedIds.has(id));
  if (racedIds.length) {
    const { data: raced, error: racedError } = await supabase.from("matches")
      .select("*").eq("user_id", userId).in("guest_import_id", racedIds);
    if (racedError || !raced) return { ok: false, importedIds: [], message: "取り込み結果を確認できませんでした。端末の戦績は保持しています。" };
    for (const saved of raced) {
      const draft = pendingDrafts.find(row => row.local_id === saved.guest_import_id)!;
      if (isSameGuestImport(saved, draft)) importedIds.push(saved.guest_import_id!);
      else conflictCount += 1;
    }
  }
  return finish();
}

function isSameGuestImport(saved: Database["public"]["Tables"]["matches"]["Row"], draft: StoredGuestMatch) {
  const rank = validateMatchRank(draft);
  return rank.ok && saved.environment_id === draft.environment_id
    && saved.result === draft.result && saved.turn_order === draft.turn_order
    && new Date(saved.played_at).getTime() === new Date(draft.played_at).getTime()
    && saved.rank_tier === rank.value.rank_tier && saved.master_group === rank.value.master_group
    && saved.grandmaster_rating === rank.value.grandmaster_rating
    && (draft.my_archetype_id ? saved.my_archetype_id === draft.my_archetype_id : saved.my_deck_id === draft.my_deck_id)
    && (draft.opponent_archetype_id ? saved.opponent_archetype_id === draft.opponent_archetype_id : saved.opponent_deck_id === draft.opponent_deck_id);
}

export async function createDeckSuggestion(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const user = await requireUser();
  const className = String(formData.get("class_name") ?? "").trim();
  const suggestedName = String(formData.get("suggested_name") ?? "").trim();
  const memo = String(formData.get("memo") ?? "").trim();

  if (!className || !suggestedName || isOtherDeck(suggestedName)) {
    return;
  }

  await supabase.from("deck_suggestions").insert({
    user_id: user.id,
    class_name: className,
    suggested_name: suggestedName,
    memo: memo || null,
    status: "pending"
  });

  revalidatePath("/decks");
}

function parseGuestMatches(raw: string): StoredGuestMatch[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    const seen = new Set<string>();
    return parsed.filter((item): item is StoredGuestMatch => {
      const valid = (
        item &&
        typeof item === "object" &&
        typeof item.environment_id === "string" &&
        typeof item.my_deck_id === "string" &&
        typeof item.opponent_deck_id === "string" &&
        ["first", "second"].includes(item.turn_order) &&
        ["win", "lose"].includes(item.result) &&
        typeof item.played_at === "string" && toValidIsoString(item.played_at) !== null &&
        (item.my_archetype_id == null || typeof item.my_archetype_id === "string") &&
        (item.opponent_archetype_id == null || typeof item.opponent_archetype_id === "string") &&
        typeof item.local_id === "string" && item.local_id.length > 0 && !seen.has(item.local_id)
      );
      if (valid) seen.add(item.local_id);
      return valid;
    });
  } catch {
    return [];
  }
}

function toValidIsoString(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

async function requireUser() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

async function requireAdminClient() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data } = await supabase.from("admin_users").select("id").eq("user_id", user.id).maybeSingle();

  if (!data) {
    redirect("/");
  }

  return supabase;
}

async function saveMatchFromForm(
  formData: FormData,
  { revalidate, matchId, intent }: { revalidate: boolean; matchId?: string; intent?: MatchSubmissionIntent }
): Promise<CreateMatchResult> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  let myDeckId = String(formData.get("my_deck_id") ?? "");
  let myArchetypeId = String(formData.get("my_archetype_id") ?? "");
  let opponentDeckId = String(formData.get("opponent_deck_id") ?? "");
  let opponentArchetypeId = String(formData.get("opponent_archetype_id") ?? "");
  const environmentId = String(formData.get("environment_id") ?? "");
  const turnOrder = String(formData.get("turn_order") ?? "") as TurnOrder;
  const result = String(formData.get("result") ?? "") as MatchResult;

  if (!user) {
    if (matchId !== undefined) return { ok: false, message: "ログインし直してください。" };
    redirect("/login");
  }

  if (intent && intent.expectedUserId !== user.id) {
    return { ok: false, status: "error", message: "ログイン中のアカウントが変わりました。元のアカウントで保存状態を確認してください。" };
  }
  // A rejected new entry can be corrected in the form. Unknown outcomes
  // (including reads during recovery) must retain the original request ID.
  const rejectEntry = (message: string): CreateMatchResult => matchId !== undefined
    ? { ok: false, message }
    : { ok: false, status: "rejected", message };

  // Read through the user's session and restrict explicitly, including admins.
  // Never accept ownership, creation time or other system fields from the form.
  const existing = matchId !== undefined ? await supabase.from("matches").select("*")
    .eq("id", matchId).eq("user_id", user.id).maybeSingle() : null;
  if (existing && (existing.error || !existing.data)) {
    return { ok: false, message: "戦績が見つからないか、操作する権限がありません。" };
  }

  if (!environmentId || !["first", "second"].includes(turnOrder) || !["win", "lose"].includes(result)) {
    return rejectEntry("入力内容を確認してください。");
  }

  const rank = validateMatchRank({
    rank_tier: formData.get("rank_tier"),
    master_group: formData.get("master_group"),
    grandmaster_rating: formData.get("grandmaster_rating")
  });
  if (!rank.ok) return rejectEntry(rank.message);

  const buildId = String(formData.get("my_build_id") ?? "").toLowerCase();
  if (buildId && (!myArchetypeId || !isDeckUuid(buildId) || user.is_anonymous !== false)) {
    return rejectEntry("使用デッキと構築を確認してください。");
  }
  const requestId = String(formData.get("request_id") ?? "").toLowerCase();
  if (!existing && !MATCH_REQUEST_ID.test(requestId)) {
    return { ok: false, status: "error", message: "登録情報を確認できません。入力内容を控えて、画面を更新してください。" };
  }
  const readRequest = () => supabase.from("matches").select("*")
    .eq("user_id", user.id).eq("request_id", requestId).maybeSingle();
  const acknowledge = async (row: Database["public"]["Tables"]["matches"]["Row"]): Promise<CreateMatchResult> => {
    const recordedBuild = await readMatchBuild(row.id).catch(() => undefined);
    if (recordedBuild === undefined) return {
      ok: false, status: "error", message: "保存した構築を確認できませんでした。同じ入力で再試行してください。"
    };
    if (!matchesRequest({ ...row, my_build_id: recordedBuild }, formData, rank.value)) return {
      ok: false, status: "conflict", message: "この登録は別の内容で保存済みです。保存済みの戦績を確認してください。上書きはしていません。"
    };
    if (revalidate) revalidateMatchDerivedPaths();
    return { ok: true, status: "replayed", matchId: row.id, savedAt: row.created_at };
  };
  if (!existing) {
    // This precedes input-window/deck resolution: an already saved request can
    // be acknowledged after the window closes or an archetype becomes inactive.
    const prior = await readRequest();
    if (prior.error) return { ok: false, status: "error", message: "保存状態を確認できませんでした。同じ入力で再試行してください。" };
    if (prior.data) return acknowledge(prior.data);
    // Deleted and never committed are indistinguishable. A check must not
    // even create compatibility decks. Only a separate explicit save may write.
    if (intent && intent.mode !== "save") return {
      ok: false, status: "missing", message: "登録が見つかりません。未保存か、保存後に削除された可能性があります。"
    };
  }

  const unavailable = { ok: false, status: "error" as const, message: "入力可能な環境を確認できませんでした。保存状態を確認してください。" };
  const open = await isEnvironmentInputEnabled(supabase, environmentId);
  if (open == null) return unavailable;
  if (!open) return rejectEntry("この環境は戦績入力を停止しています。");

  const archetypeDecks = await ensureCompatDecksForSelectedArchetypes(
    supabase,
    user.id,
    [myArchetypeId, opponentArchetypeId].filter(id => Boolean(id)
      && id !== existing?.data?.my_archetype_id && id !== existing?.data?.opponent_archetype_id)
  );

  if (!archetypeDecks) return { ok: false, status: "error", message: "デッキ情報を取得できませんでした。保存状態を確認してください。" };

  // Previously selected inactive archetypes can be retained, without creating decks.
  for (const [archetypeId, deckId] of [[existing?.data?.my_archetype_id, existing?.data?.my_deck_id],
    [existing?.data?.opponent_archetype_id, existing?.data?.opponent_deck_id]]) {
    if (archetypeId && deckId) archetypeDecks.set(archetypeId, deckId);
  }

  if (myArchetypeId) {
    myDeckId = myArchetypeId === existing?.data?.my_archetype_id
      ? existing.data.my_deck_id : archetypeDecks.get(myArchetypeId) ?? "";
  } else if (myDeckId && !existing) {
    myArchetypeId = await findArchetypeForDeck(supabase, myDeckId);
  }

  if (opponentArchetypeId) {
    opponentDeckId = opponentArchetypeId === existing?.data?.opponent_archetype_id
      ? existing.data.opponent_deck_id : archetypeDecks.get(opponentArchetypeId) ?? "";
  } else if (opponentDeckId && !existing) {
    opponentArchetypeId = await findArchetypeForDeck(supabase, opponentDeckId);
  }

  if (!myDeckId || !opponentDeckId) {
    return rejectEntry("デッキ情報を保存できませんでした。");
  }

  const stillOpen = await isEnvironmentInputEnabled(supabase, environmentId);
  if (stillOpen == null) return unavailable;
  if (!stillOpen) return rejectEntry("この環境は現在戦績を入力できません。入力画面を更新してください。");

  const values = {
    ...rank.value,
    environment_id: environmentId,
    my_deck_id: myDeckId,
    opponent_deck_id: opponentDeckId,
    my_archetype_id: myArchetypeId || null,
    opponent_archetype_id: opponentArchetypeId || null,
    turn_order: turnOrder,
    result
  };
  // Write the private build assignment atomically with its match. A missing
  // field keeps the existing write path, including older pending requests.
  const response = formData.has("my_build_id")
    ? await supabase.rpc("save_member_match", {
      p_match: values, p_id: matchId ?? null, p_request_id: existing ? null : requestId, p_build_id: buildId || null
    }).maybeSingle()
    : existing
      ? await supabase.from("matches").update(values).eq("id", matchId!).eq("user_id", user.id).select("id").maybeSingle()
      : await supabase.from("matches").upsert(
        { ...values, user_id: user.id, request_id: requestId, played_at: new Date().toISOString() },
        { onConflict: "user_id,request_id", ignoreDuplicates: true }
      ).select("id,created_at").maybeSingle();
  const { error } = response;

  if (error) {
    const message = buildId && (error.code === "23503" || error.code === "23514")
      ? "使用デッキと構築が一致しません。デッキ管理で構築を確認してください。"
      : error.message;
    // A constraint violation or a trigger exception (e.g. input closed
    // during INSERT) rolls back the transaction. Transport errors may follow COMMIT.
    if (["23503", "23514", "P0001"].includes(error.code)) return rejectEntry(message);
    return { ok: false, ...(!existing ? { status: "error" as const } : {}), message };
  }
  if (existing && !response.data) return { ok: false, message: "戦績が見つからないか、操作する権限がありません。" };
  if (!existing && !response.data) {
    // A concurrent request won the UNIQUE conflict. DO NOTHING never overwrites.
    const prior = await readRequest();
    if (prior.error || !prior.data) return { ok: false, status: "error", message: "保存状態を確認できませんでした。同じ入力で再試行してください。" };
    return acknowledge(prior.data);
  }

  if (revalidate) {
    revalidateMatchDerivedPaths();
  }
  if (existing) {
    revalidatePath("/environment");
    revalidatePath("/admin/weekly-report");
    revalidatePath("/admin/obs/environment");
  }

  if (existing) return { ok: true };
  const inserted = response.data as Pick<Database["public"]["Tables"]["matches"]["Row"], "id" | "created_at">;
  return { ok: true, status: "inserted", matchId: inserted.id, savedAt: inserted.created_at };
}

async function ensureCompatDecksForSelectedArchetypes(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  archetypeIds: string[]
) {
  const uniqueArchetypeIds = Array.from(new Set(archetypeIds));
  const deckIdsByArchetypeId = new Map<string, string>();

  if (uniqueArchetypeIds.length === 0) {
    return deckIdsByArchetypeId;
  }

  const { data: archetypes, error: archetypesError } = await supabase
    .from("deck_archetypes")
    .select("id, name, class_name")
    .in("id", uniqueArchetypeIds)
    .eq("is_active", true);

  if (archetypesError) return null;
  if (!archetypes || archetypes.length !== uniqueArchetypeIds.length) {
    return deckIdsByArchetypeId;
  }

  const archetypesToCreate = Array.from(new Map(archetypes.map((archetype) => [archetype.name, archetype])).values());

  await supabase.from("decks").upsert(
    archetypesToCreate.map((archetype) => ({
      user_id: userId,
      name: archetype.name,
      class_name: archetype.class_name,
      deck_type: "my_deck" as const,
      sort_order: 999
    })),
    { onConflict: "user_id,deck_type,name", ignoreDuplicates: true }
  );

  const { data: decks, error: decksError } = await supabase
    .from("decks")
    .select("id, name, class_name")
    .eq("user_id", userId)
    .eq("deck_type", "my_deck")
    .in(
      "name",
      archetypes.map((archetype) => archetype.name)
    );

  if (decksError) return null;
  const decksByName = new Map((decks ?? []).map((deck) => [deck.name, deck]));

  for (const archetype of archetypes) {
    const deck = decksByName.get(archetype.name);
    if (deck && deck.class_name === archetype.class_name) {
      deckIdsByArchetypeId.set(archetype.id, deck.id);
    }
  }

  return deckIdsByArchetypeId;
}

async function isEnvironmentInputEnabled(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  environmentId: string
) {
  const { data, error } = await supabase
    .from("environments")
    .select("allow_match_input, match_input_start_at, match_input_end_at")
    .eq("id", environmentId)
    .maybeSingle();

  return error ? null : data != null && isInputOpen(data);
}

function revalidateMatchDerivedPaths() {
  revalidatePath("/");
  revalidatePath("/analysis");
  revalidatePath("/matrix");
}

function revalidateDeckPaths() {
  revalidatePath("/decks");
  revalidatePath("/matches");
  revalidatePath("/analysis");
  revalidatePath("/matrix");
}

async function ensureCompatDecksForGuestImport(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  archetypeIds: string[]
) {
  let failed = false;
  const uniqueIds = [...new Set(archetypeIds)];
  const deckIds = new Map<string, string>();
  const archetypesById = new Map<string, { id: string; name: string; class_name: string }>();
  // Bound IN-query URLs even when all 200 matches use different decks.
  const batchSize = 100;
  for (let offset = 0; offset < uniqueIds.length; offset += batchSize) {
    const { data, error } = await supabase.from("deck_archetypes")
      .select("id, name, class_name").in("id", uniqueIds.slice(offset, offset + batchSize));
    if (error || !data) failed = true;
    for (const archetype of data ?? []) archetypesById.set(archetype.id, archetype);
  }

  // Unlike single-match input, imports retain readable inactive archetypes and
  // skip only unresolvable matches. Preserve the old first-seen name conflict rule.
  const archetypesByName = new Map<string, { name: string; class_name: string }>();
  for (const id of uniqueIds) {
    const archetype = archetypesById.get(id);
    if (archetype && !archetypesByName.has(archetype.name)) archetypesByName.set(archetype.name, archetype);
  }
  const decksByName = new Map<string, { id: string; name: string; class_name: string }>();
  async function readDecks(names: string[]) {
    for (let offset = 0; offset < names.length; offset += batchSize) {
      const { data, error } = await supabase.from("decks").select("id, name, class_name")
        .eq("user_id", userId).eq("deck_type", "my_deck").in("name", names.slice(offset, offset + batchSize));
      if (error || !data) return false;
      for (const deck of data ?? []) decksByName.set(deck.name, deck);
    }
    return true;
  }
  if (!(await readDecks([...archetypesByName.keys()]))) return { deckIds, failed: true };
  const missing = [...archetypesByName.values()].filter((archetype) => !decksByName.has(archetype.name));
  if (missing.length > 0) {
    const { error } = await supabase.from("decks").upsert(
      missing.map((archetype) => ({
        user_id: userId, name: archetype.name, class_name: archetype.class_name,
        deck_type: "my_deck" as const, sort_order: 999
      })),
      { onConflict: "user_id,deck_type,name", ignoreDuplicates: true }
    );
    // Read the persisted IDs, including rows another request created concurrently.
    // As before, only resolvable matches are imported even if deck creation fails.
    if (!(await readDecks(missing.map((archetype) => archetype.name))) || error) failed = true;
  }

  for (const [id, archetype] of archetypesById) {
    const deck = decksByName.get(archetype.name);
    if (deck && deck.class_name === archetype.class_name) deckIds.set(id, deck.id);
  }
  return { deckIds, failed };
}

async function findArchetypeForDeck(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  deckId: string
) {
  const { data: deck } = await supabase
    .from("decks")
    .select("name, class_name")
    .eq("id", deckId)
    .maybeSingle();

  if (!deck) {
    return "";
  }

  const { data: archetype } = await supabase
    .from("deck_archetypes")
    .select("id")
    .eq("name", currentDeckName(deck.name, deck.class_name))
    .eq("class_name", deck.class_name)
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .limit(1)
    .maybeSingle();

  return (archetype?.id as string | undefined) ?? "";
}
