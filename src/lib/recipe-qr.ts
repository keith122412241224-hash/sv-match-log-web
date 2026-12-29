import jsQR from "jsqr";
import { parseBuildCards, type BuildCard } from "./member-decks";

const digits = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";

// Deck Portal writes one four-digit base-64 card ID per copy, including foils.
// Never follow a URL from a QR. The caller also validates against the catalog
// and the class of the user's selected deck before applying this result.
export function parseRecipeQR(payload: string): BuildCard[] | null {
  if (typeof payload !== "string" || payload.length > 2048 ||
      !/^https:\/\/shadowverse-wb\.com\/(?:[a-z]{2,3}\/deck\/detail|web\/Deck\/share)\/?\?[^#\s\\]+$/.test(payload)) return null;
  const hashes = new URL(payload).searchParams.getAll("hash");
  if (hashes.length !== 1 || !/^[1-4]\.[1-7](?:\.[0-9A-Za-z_-]{4}){40}$/.test(hashes[0])) return null;

  const [, leader, ...tokens] = hashes[0].split(".");
  const copies = new Map<number, number>();
  for (const token of tokens) {
    let id = 0;
    for (const char of token) id = id * 64 + digits.indexOf(char);
    const cardLeader = Math.floor(id / 10000) % 10;
    if (id < 10000000 || (cardLeader !== 0 && cardLeader !== Number(leader))) return null;
    copies.set(id, (copies.get(id) ?? 0) + 1);
  }
  return parseBuildCards(Array.from(copies, ([id, count]) => ({ id, count })));
}

// Search the white frame first. Isolating this region keeps small QR codes
// sharp and bounds allocations even in large landscape screenshots.
function findFrame({ data, width, height }: ImageData) {
  const white = (x: number, y: number) => data[(y * width + x) * 4 + 1] > 220;
  for (let y = 2; y < height - 70; y += 3) {
    let left = 0;
    for (let x = 0; x <= width; x++) {
      if (x < width && white(x, y)) continue;
      const size = x - left;
      if (size >= 70 && y + size * 0.95 < height) {
        const margin = Math.round(size * 0.05);
        const edge = [0.2, 0.5, 0.8].every(ratio => {
          const row = y + Math.round(size * ratio);
          return white(left + margin, row) && white(x - margin, row);
        });
        if (edge) {
          let dark = 0;
          const row = y + Math.round(size / 2);
          for (let i = left; i < x; i++) if (!white(i, row)) dark++;
          if (dark > size / 5 && dark < size * 0.7) return { left, top: y, size };
        }
      }
      left = x + 1;
    }
  }
  return null;
}

function scan(pixels: ImageData, left: number, top: number, w: number, h: number, limit: number) {
  const step = Math.max(1, Math.max(w, h) / limit);
  const width = Math.floor(w / step), height = Math.floor(h / step);
  if (width < 57 || height < 57) return null;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const start = ((top + Math.floor(y * step)) * pixels.width + left) * 4;
    if (step === 1) {
      data.set(pixels.data.subarray(start, start + width * 4), y * width * 4);
      continue;
    }
    for (let x = 0; x < width; x++) {
      const source = start + Math.floor(x * step) * 4;
      const dest = (y * width + x) * 4;
      data[dest] = data[dest + 1] = data[dest + 2] = pixels.data[source + 1];
    }
  }
  const qr = jsQR(data, width, height, { inversionAttempts: "dontInvert" });
  return qr && parseRecipeQR(qr.data);
}

export function scanRecipeQR(pixels: ImageData): BuildCard[] | null {
  const { data, width, height } = pixels;
  if (width < 57 || height < 57 || width * height * 4 !== data.length) return null;
  const frame = findFrame(pixels);
  if (frame) {
    const { left, top, size } = frame;
    const cards = scan(pixels, left, top, size, Math.min(size, height - top), 512);
    if (cards) return cards;
  }
  // QR-only crops or images on a white background may have no distinct frame.
  return scan(pixels, 0, 0, width, height, 1100);
}
