import sharp from "sharp";
import { leaders } from "./card-search";
import { catalog } from "./card-catalog";
import type { BuildCard } from "./member-decks";

const cardClasses = new Map(catalog.cards.filter(c => !c.token).map(c => [c.id, c.leader]));

export function isRecipeFor(cards: BuildCard[], deckClass: string) {
  return cards.every(({ id }) => {
    const leader = cardClasses.get(id);
    return leader === 0 || (leader !== undefined && leaders[leader] === deckClass);
  });
}

// Only decoded still images reach the database. Rotation is applied before
// sharp strips EXIF and other metadata. Bound both decode and stored size.
export async function encodeRecipe(file: File): Promise<string | null> {
  if (!file.size || file.size > 900 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) return null;
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const input = sharp(bytes, { limitInputPixels: 20_000_000, failOn: "error" });
    const { format, pages } = await input.metadata();
    if (!["jpeg", "png", "webp"].includes(format) || (pages ?? 1) !== 1) return null;
    for (const [size, quality] of [[1800, 87], [1440, 76], [1080, 64], [800, 55]]) {
      const encoded = await input.clone().rotate().resize(size, size, { fit: "inside", withoutEnlargement: true })
        .webp({ quality }).toBuffer();
      if (encoded.length <= 240 * 1024) return encoded.toString("base64");
    }
  } catch { return null; }
  return null;
}
