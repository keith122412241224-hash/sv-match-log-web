// Small masks for ×, 1, 2 and 3. Blur the strokes slightly so the same
// templates work when the entire digit is only five pixels tall.
const masks = [
  ["0300030", "0070700", "0009000", "0070700", "0300030"],
  ["0169000", "0009000", "0009000", "0009000", "0009000"],
  ["0175600", "0101800", "0009000", "0080000", "0478700"],
  ["0175600", "0101800", "0024600", "0000800", "0065300"],
].map(rows => {
  let mask = Array.from("0000000" + rows.join("") + "0000000", Number);
  for (const step of [1, 7]) {
    mask = mask.map((n, i) => 0.76 * n + 0.12 * ((mask[i - step] ?? 0) + (mask[i + step] ?? 0)));
  }
  const mean = mask.reduce((sum, n) => sum + n, 0) / mask.length;
  const norm = Math.hypot(...mask.map(n => n - mean));
  return mask.map(n => (n - mean) / norm);
});

function light(data: Uint8ClampedArray, i: number) {
  return 0.3 * data[i] + 0.6 * data[i + 1] + 0.1 * data[i + 2];
}

// Sample a 7 × 7 grid at subpixel positions. Return its contrast (L2 norm)
// for normalized correlation, rejecting low contrast and clipped badges.
function sample(image: ImageData, x: number, y: number, step: number, grid: Float32Array) {
  const { width, height, data } = image;
  if (x < 0 || y < 0 || x + 6 * step >= width - 1 || y + 6 * step >= height - 1) return 0;
  let sum = 0;
  let squares = 0;
  for (let row = 0; row < 7; row++) {
    const py = y + step * row;
    const dy = py - Math.floor(py);
    for (let col = 0; col < 7; col++) {
      const px = x + step * col;
      const dx = px - Math.floor(px);
      const a = (Math.floor(py) * width + Math.floor(px)) * 4;
      const b = a + width * 4;
      const top = (1 - dx) * light(data, a) + dx * light(data, a + 4);
      const bottom = (1 - dx) * light(data, b) + dx * light(data, b + 4);
      const value = (1 - dy) * top + dy * bottom;
      grid[row * 7 + col] = value;
      sum += value;
      squares += value * value;
    }
  }
  const norm = Math.sqrt(squares - sum * sum / grid.length);
  return norm >= 7 * 14 ? norm : 0;
}

function similarity(grid: Float32Array, mask: number[], norm: number) {
  let dot = 0;
  for (let i = 0; i < grid.length; i++) dot += grid[i] * mask[i];
  return dot / norm;
}

// x/y are the card slot's top left. In a slot 180 units wide the × and the
// digit are centered at (134, 8) and (151, 7.5). Search nearby translations
// together so a bright patch of artwork alone cannot decide the quantity.
export function recipeQuantity(image: ImageData, x: number, y: number, size: number): 1 | 2 | 3 | null {
  if (size < 54) return null;
  const scale = size / 180;
  const grid = new Float32Array(49);
  const scores = [0, 0, 0, 0];
  for (let dy = -6; dy <= 6; dy += 0.75) {
    for (let dx = -6; dx <= 6; dx += 0.75) {
      const left = x - 0.5 + scale * (125 + dx);
      const top = y - 0.5 + scale * (-1 + dy);
      const crossNorm = sample(image, left, top, scale * 3, grid);
      if (!crossNorm) continue;
      const cross = similarity(grid, masks[0], crossNorm);
      if (cross < 0.55) continue;
      const norm = sample(image, left + 17 * scale, top - 0.5 * scale, scale * 3, grid);
      if (!norm) continue;
      for (let n = 1; n <= 3; n++) {
        const digit = similarity(grid, masks[n], norm);
        scores[n] = Math.max(scores[n], 0.4 * cross + 0.6 * digit);
      }
    }
  }
  const [best, next] = ([1, 2, 3] as const).slice().sort((a, b) => scores[b] - scores[a]);
  return scores[best] >= 0.78 && scores[best] - scores[next] >= 0.02 ? best : null;
}
