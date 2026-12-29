import { scanRecipeQR } from "./recipe-qr";
import { scanRecipeArt, type MissedSlot } from "./recipe-art";
import type { Detection } from "./recipe-scan";

async function scan(pixels: ImageData, ids: Set<number>): Promise<Detection> {
  const cards = scanRecipeQR(pixels);
  if (cards) return { source: "qr", cards, missing: [] };

  // Same public reference for every scan. Never send pixels or follow a QR URL.
  const response = await fetch("/recipe-art.bin", { credentials: "omit", redirect: "error" });
  if (!response.ok) throw Error();
  const missing: MissedSlot[] = [];
  const found = scanRecipeArt(pixels, await response.arrayBuffer(), ids, missing);
  return { source: "art", cards: found, missing };
}

self.onmessage = async (event: MessageEvent<{ pixels: ImageData; ids: Set<number> }>) => {
  try {
    self.postMessage(await scan(event.data.pixels, event.data.ids));
  } catch {
    self.postMessage(null);
  }
};
