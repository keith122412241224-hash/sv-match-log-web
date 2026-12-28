import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SHADOWVERSE_CLASSES } from "@/lib/constants";
import { deckPortrait } from "@/lib/deck-portraits";
import { IMAGE_BUCKET, REVIEW_ICON_PREFIX, UUID, type CreatorImage } from "./model";
import { CreatorError, databaseError, getCreatorImages, type creatorClient } from "./server";

type Client = Awaited<ReturnType<typeof creatorClient>>["client"];
type Deck = { id: string; name: string; class_name: string };
const changed = () => new CreatorError("標準デッキまたはアイコンが更新されました。総合環境評価から再度作成してください。", 409);

async function portrait(deck: Deck, card: number | null) {
  const leader = SHADOWVERSE_CLASSES.find(c => c === deck.class_name);
  if (!leader || (deckPortrait(deck.name, leader)?.card ?? null) !== card) throw changed();
  // Only catalogue entries determine the file; never read a client-supplied path.
  const file = card ? `deck-icons/${card}.webp` : `classicon/${leader}.png`;
  const bytes = await readFile(join(process.cwd(), "public", file)).catch(() => {
    throw new CreatorError(`${deck.name}のアイコンを読み込めません。時間をおいて再度お試しください。`, 503);
  });
  const key = createHash("sha256").update(JSON.stringify(["review-icon-v1", deck.id, deck.name, file])).update(bytes).digest();
  return { deck, bytes, key, name: REVIEW_ICON_PREFIX + deck.name, extension: card ? "webp" : "png" };
}

type Portrait = Awaited<ReturnType<typeof portrait>>;

// Stable UUIDs let simultaneous saves converge. If an admin edits an imported
// library entry, leave it (and every work that uses it) intact and try a new ID.
function imageId(icon: Portrait, attempt: number) {
  const bytes = createHash("sha256").update(icon.key).update(String(attempt)).digest();
  bytes[6] = (bytes[6] & 15) | 0x40;
  bytes[8] = (bytes[8] & 63) | 0x80;
  const hex = bytes.toString("hex", 0, 16);
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

async function saveMissing(client: Client, userId: string, missing: Map<string, Portrait>) {
  const uploads = [...missing].map(([id, icon]) => ({
    icon, row: { id, name: icon.name, archetype_id: icon.deck.id, created_by: userId, object_path: `${randomUUID()}.${icon.extension}` }
  }));
  // Match the manual upload outbox. Failed batches and concurrent losers
  // retain their cleanup reservation. Only acknowledge paths we actually won.
  const ready_after = new Date(Date.now() + 3600000).toISOString();
  const pending = await client.from("creator_storage_cleanup").insert(uploads.map(({ row }) => ({ object_path: row.object_path, ready_after })));
  databaseError(pending.error);
  for (let i = 0; i < uploads.length; i += 4) {
    const results = await Promise.all(uploads.slice(i, i + 4).map(({ row, icon }) =>
      client.storage.from(IMAGE_BUCKET).upload(row.object_path, icon.bytes, { contentType: `image/${icon.extension}`, upsert: false })));
    if (results.some(result => result.error)) throw new CreatorError("アイコンを保存できませんでした。再度保存してください。", 503);
  }
  const inserted = await client.from("creator_images").upsert(uploads.map(u => u.row), { onConflict: "id", ignoreDuplicates: true }).select("*");
  databaseError(inserted.error);
  const images = (inserted.data ?? []) as CreatorImage[];
  if (images.length) await client.from("creator_storage_cleanup").delete().in("object_path", images.map(i => i.object_path));
  return images.length === missing.size ? images : getCreatorImages(client, [...missing.keys()]);
}

/** Called only on explicit save by an authenticated creator. Validate the entire selection before writing. */
export async function saveReviewPortraits(client: Client, userId: string, requested: unknown): Promise<CreatorImage[]> {
  if (!Array.isArray(requested) || requested.length > 100) throw new CreatorError("アイコンは100件まで指定できます。");
  const cards = new Map<string, number | null>();
  for (const entry of requested) {
    if (typeof entry?.deckId !== "string" || !UUID.test(entry.deckId) || cards.has(entry.deckId) ||
        !(entry.card === null || Number.isSafeInteger(entry.card))) throw new CreatorError("アイコンの指定が不正です。");
    cards.set(entry.deckId, entry.card);
  }
  const ids = [...cards.keys()];
  const icons: Portrait[] = [];
  for (let start = 0; start < ids.length; start += 30) {
    const chunk = ids.slice(start, start + 30);
    const decks = await client.from("deck_archetypes").select("id,name,class_name").in("id", chunk);
    databaseError(decks.error);
    if (decks.data?.length !== chunk.length) throw changed();
    icons.push(...await Promise.all(decks.data.map((deck: Deck) => portrait(deck, cards.get(deck.id)!))));
  }

  const saved = new Map<string, CreatorImage>();
  for (let start = 0; start < icons.length; start += 30) {
    let candidates = icons.slice(start, start + 30);
    for (let attempt = 0; candidates.length; attempt++) {
      if (attempt >= 32) throw new CreatorError("アイコンを登録できません。共通画像ライブラリを確認してください。", 409);
      const byId = new Map(candidates.map(icon => [imageId(icon, attempt), icon]));
      const missing = new Map(byId);
      const existing = await client.from("creator_images").select("*").in("id", [...missing.keys()]);
      databaseError(existing.error);
      const images = (existing.data ?? []) as CreatorImage[];
      for (const image of images) missing.delete(image.id);
      if (missing.size) images.push(...await saveMissing(client, userId, missing));
      for (const image of images) {
        const icon = byId.get(image.id);
        if (icon && image.revision === 1 && image.archetype_id === icon.deck.id && image.name === icon.name) saved.set(icon.deck.id, image);
      }
      candidates = candidates.filter(icon => !saved.has(icon.deck.id));
    }
  }
  return ids.map(id => saved.get(id)!);
}
