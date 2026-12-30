"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildXid, getMemberDeckState } from "@/lib/member-decks-server";
import { isDeckUuid, parseBuildCards, type DeckChangeResult } from "@/lib/member-decks";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type Failure = { code: string; message: string };
const invalid = "デッキと構築の入力内容を確認してください。";
function failure(message: string): DeckChangeResult { return { ok: false, message }; }

async function finish(error: Failure | null, buildId?: string): Promise<DeckChangeResult> {
  if (error) {
    if (error.code === "23505") return failure("同じデッキに同名の構築があります。非表示の構築もご確認ください。");
    if (error.message === "image_limit") return failure("画像を保存できるのは10構築までです。他の構築から画像を外してください。");
    if (error.message === "build_limit") return failure("構築数が上限の200件に達しました。既存の構築を編集してください。");
    return failure("保存できませんでした。ページを更新し、デッキと構築を確認してください。");
  }
  revalidatePath("/decks");
  revalidatePath("/matches");
  revalidatePath("/analysis");
  const state = await getMemberDeckState();
  if (state.unavailable) return failure("保存しましたが、再取得できませんでした。ページを更新してください。");
  return { ok: true, state, buildId };
}

async function asMember(action: (db: Client, userId: string) => Promise<DeckChangeResult>): Promise<DeckChangeResult> {
  const user = await getCurrentUser();
  if (user?.is_anonymous !== false) return failure("会員アカウントでログインしてください。");
  return action(await createSupabaseServerClient(), user.id);
}

export async function setDeckFavorite(archetypeId: string, favorite: boolean): Promise<DeckChangeResult> {
  if (!isDeckUuid(archetypeId) || typeof favorite !== "boolean") return failure(invalid);
  return asMember(async db => {
    const { error } = await db.rpc("set_member_deck", { p_deck: archetypeId, p_favorite: favorite, p_build: null });
    return finish(error);
  });
}

export async function setActiveBuild(archetypeId: string, buildId: string | null): Promise<DeckChangeResult> {
  if (!isDeckUuid(archetypeId) || (buildId !== null && !isDeckUuid(buildId))) return failure(invalid);
  return asMember(async db => {
    const { error } = await db.rpc("set_member_deck", { p_deck: archetypeId, p_favorite: null, p_build: buildId });
    return finish(error);
  });
}

export async function setBuildArchived(buildId: string, archived: boolean): Promise<DeckChangeResult> {
  if (!isDeckUuid(buildId) || typeof archived !== "boolean") return failure(invalid);
  return asMember(async (db, userId) => {
    const { data, error } = await db.from("deck_builds").update({ archived }).eq("id", buildId)
      .eq("user_id", userId).select("id").single();
    return finish(error, data?.id);
  });
}

export async function saveDeckBuild(form: FormData): Promise<DeckChangeResult> {
  if (!(form instanceof FormData)) return failure(invalid);
  const archetype = form.get("archetype_id"), id = form.get("id");
  const rawName = form.get(id ? "edited_name" : "name"), name = typeof rawName === "string" ? rawName.trim() : "";
  if (!isDeckUuid(archetype) || (id !== null && !isDeckUuid(id))) return failure(invalid);
  const revision = buildXid(form.get("revision"));
  if (id && (!revision || form.has("name"))) {
    return failure("構築の更新状況を確認できません。ページを再読み込みしてください。");
  }
  if ((!id || rawName !== null) && (!name || [...name].length > 40 || /\p{Cc}/u.test(name))) {
    return failure("構築名は1〜40文字で入力してください。");
  }
  const image = form.get("image"), remove = form.get("remove_image") === "1";
  if (image !== null && (typeof image === "string" || remove)) return failure(invalid);
  if (id && !name && !form.has("cards") && !image && !remove) return failure("変更がありません。");
  let rawCards: unknown;
  try { rawCards = JSON.parse(String(form.get("cards") ?? "[]")); } catch { return failure(invalid); }
  const cards = parseBuildCards(rawCards);
  if (!cards) return failure("カードは1種類3枚まで、合計40枚以内で登録してください。");

  return asMember(async (db, userId) => {
    const { data: deck } = await db.from("deck_archetypes").select("class_name,is_active").eq("id", archetype).maybeSingle();
    if (!deck || (!id && !deck.is_active)) return failure("この標準デッキは現在登録できません。");
    if (cards.length && !(await import("@/lib/deck-recipe")).isRecipeFor(cards, deck.class_name)) {
      return failure("このデッキのクラスで使えるカードを選択してください。");
    }
    const changes: { name?: string; cards?: typeof cards; recipe_image?: string | null } = {};
    if (name) changes.name = name;
    if (form.has("cards")) changes.cards = cards;
    if (remove) changes.recipe_image = null;
    if (image) {
      const encoded = await (await import("@/lib/deck-recipe")).encodeRecipe(image);
      if (!encoded) return failure("画像を保存できませんでした。PNG・JPEG・WebPの静止画をご利用ください。");
      changes.recipe_image = encoded;
    }
    const collection = db.from("deck_builds");
    if (!id) {
      const { data, error } = await collection.insert({ ...changes, name, archetype_id: archetype }).select("id").single();
      return finish(error, data?.id);
    }
    // Compare inside the UPDATE, including for image-only changes. A separate
    // version read before writing would allow another tab to win in between.
    const { data, error } = await collection.update(changes).eq("user_id", userId)
      .eq("id", id).eq("archetype_id", archetype).eq("xmin", revision!).select("id").maybeSingle();
    if (error || data) return finish(error, data?.id);
    const current = await getMemberDeckState();
    if (!current.builds.some(b => b.id === id && b.archetype_id === archetype)) {
      return failure("構築を確認できません。ページを再読み込みしてください。");
    }
    return { ok: false, message: "編集中にこの構築が更新されました。", conflict: current };
  });
}
