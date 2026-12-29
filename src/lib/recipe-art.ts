import { recipeQuantity } from "./recipe-quantity";

export type MissedSlot = { row: number; column: number; count: number | null };
type Grid = { x: number; y: number; size: number; columns: number };
const colors = 8 * 9 * 3;

// The game puts the same green cost disc at the top left of every card.
// Locate a row by looking for evenly spaced discs, independent of the
// screenshot's margins, headers, or position inside another screenshot.
function findGrid(mask: Uint8Array, width: number, height: number): Grid | null {
  const radius = Math.max(3, Math.round(width * .0085));
  const scores = new Uint32Array(height);
  for (let i = 0; i < mask.length; i++) if (mask[i]) scores[Math.floor(i / width)]++;
  let best: Grid | null = null;
  for (let peak = 0; peak < 16; peak++) {
    let y = 0;
    for (let j = 1; j < height; j++) if (scores[j] > scores[y]) y = j;
    if (scores[y] < width * .04) break;
    scores.fill(0, Math.max(0, y - radius * 2), y + radius * 2 + 1);
    const spans: { left: number; right: number }[] = [];
    for (let x = 0; x < width; x++) {
      let hits = 0;
      for (let j = Math.max(0, y - radius); j < Math.min(height, y + radius); j++) {
        hits += mask[j * width + x];
      }
      if (hits < radius * .36) continue;
      const prior = spans[spans.length - 1];
      if (prior && x - prior.right < radius) prior.right = x + 1;
      else spans.push({ left: x, right: x + 1 });
    }
    const discs = spans.filter(({ left, right }) => right - left >= radius)
      .map(({ left, right }) => ({ center: (left + right) / 2, diameter: right - left }));
    // Fit the entire row rather than propagating rounding error from one gap.
    for (let i = 0; i < discs.length; i++) {
      const x = discs[i].center;
      for (let j = i + 3; j < discs.length; j++) {
        for (let cols = 12; cols > Math.max(3, best?.columns ?? 0); cols--) {
          const size = (discs[j].center - x) / (cols - 1);
          if (size < Math.max(54, width * .045) || size > width * .25) continue;
          const aligned = discs.slice(i, j + 1).filter(({ center, diameter }) => {
            const step = (center - x) / size;
            return diameter >= size * .125 && diameter < size * .28 &&
              Math.abs(step - Math.round(step)) < .045;
          });
          if (aligned.length === cols) best = { x, y, size, columns: cols };
        }
      }
    }
  }
  return best;
}

// Look for the same disc on shorter rows. Average the green pixels to
// center the row precisely enough to sample the small quantity badge.
function rowCenter(mask: Uint8Array, width: number, height: number, grid: Grid, y: number) {
  const { x, size, columns } = grid;
  const occupied: number[] = [];
  let sum = 0, total = 0;
  for (let column = 0; column < columns; column++) {
    const cx = x + size * column;
    let pixels = 0, position = 0;
    for (let j = Math.max(0, Math.round(y - .18 * size)); j < Math.min(height, y + .18 * size); j++) {
      const left = Math.max(0, Math.round(cx - .1 * size));
      for (let i = left; i < Math.min(width, cx + .1 * size); i++) {
        if (mask[j * width + i]) { pixels++; position += j + .5; }
      }
    }
    if (pixels >= size * size * .012 && pixels <= size * size * .05) {
      sum += position;
      total += pixels;
      occupied.push(column);
    }
  }
  return total ? { center: sum / total, occupied } : null;
}

// Same interior and 8 × 9 grid as scripts/prepare-recipe-art.cjs.
function sample(image: ImageData, x: number, y: number, size: number) {
  const { data, width } = image;
  const rgb = new Uint8Array(colors);
  const scale = size / 318;
  let offset = 0;
  for (let top = 88; top < 349; top += 29) {
    for (let left = 48; left < 280; left += 29) {
      const x0 = Math.round(x + left * scale), x1 = Math.round(x + (left + 29) * scale);
      const y0 = Math.round(y + top * scale), y1 = Math.round(y + (top + 29) * scale);
      const count = (x1 - x0) * (y1 - y0);
      let r = 0, g = 0, b = 0;
      for (let j = y0; j < y1; j++) {
        for (let i = x0; i < x1; i++) {
          const pixel = (j * width + i) * 4;
          r += data[pixel]; g += data[pixel + 1]; b += data[pixel + 2];
        }
      }
      rgb[offset++] = Math.round(r / count);
      rgb[offset++] = Math.round(g / count);
      rgb[offset++] = Math.round(b / count);
    }
  }
  return rgb;
}

// Compare against ALL classes first: an invalid card must never be replaced
// by a less similar card from the selected class. Discard ambiguous matches.
function identify(rgb: Uint8Array, index: Uint8Array) {
  const view = new DataView(index.buffer, index.byteOffset, index.byteLength);
  let best = Infinity, next = Infinity, id = 0;
  for (let offset = 4; offset < index.length; offset += colors + 4) {
    let squared = 0, sum = 0;
    for (let i = 0; i < colors; i++) {
      const difference = rgb[i] - index[offset + 4 + i];
      squared += difference * difference;
      sum += difference;
    }
    // Animated cards can have brighter artwork than the catalog.
    const distance = squared / colors - .8 * (sum / colors) ** 2;
    // Multiple styles share a card ID. Only a *different* card can be
    // the runner-up, even if an earlier style had the best score so far.
    const candidate = view.getUint32(offset, true);
    if (distance < best) {
      if (candidate !== id) next = best;
      best = distance;
      id = candidate;
    } else if (candidate !== id && distance < next) next = distance;
  }
  return best < 28 ** 2 && best < next * .49 ? id : null;
}

export function scanRecipeArt(
  image: ImageData, reference: ArrayBuffer, validIds: Set<number>, missed: MissedSlot[] = []
) {
  const { width, height, data } = image;
  const index = new Uint8Array(reference);
  if (width < 216 || height < 60 || width * height * 4 !== data.length || index.length < 4 || (index.length - 4) % (colors + 4) ||
    new DataView(reference).getUint32(0) !== 0x41525431) return [];
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) {
    const g = data[4 * i + 1];
    if (g > 67 && g < 190 && g > data[i * 4] + 20 && g > data[i * 4 + 2] + 24) mask[i] = 1;
  }
  const grid = findGrid(mask, width, height);
  if (!grid) return [];
  const { size } = grid;
  const entries = new Map<number, number>();
  let line = 0;
  for (let row = -3; row <= 3; row++) {
    const band = rowCenter(mask, width, height, grid, grid.y + row * size * 1.39);
    if (!band) continue;
    const y = band.center - size * .177;
    if (y < 0 || y + size * 1.1 > height) continue;
    let detected = false;
    for (const col of band.occupied) {
      const x = grid.x + (col - .118) * size;
      if (x + .15 * size < 0 || x + .89 * size > width) continue;
      const id = identify(sample(image, x, y, size), index);
      const count = recipeQuantity(image, x, y, size);
      if (!id && !count) continue;
      if (!detected) { line++; detected = true; }
      if (id && count && validIds.has(id)) entries.set(id, (entries.get(id) ?? 0) + count);
      else missed.push({ row: line, column: col + 1, count });
    }
  }
  const cards = Array.from(entries, ([id, count]) => ({ id, count }));
  if (cards.some(card => card.count > 3) || cards.reduce((n, c) => n + c.count, 0) > 40) return [];
  return cards;
}
