/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const { scanRecipeArt } = require("../src/lib/recipe-art");

// Synthetic, two-colour swatches and vector badges. No user screenshots,
// catalog images, fonts or network in the fixtures.
const palette = [
  [155, 43, 45], [80, 53, 180], [180, 160, 57], [56, 170, 190],
  [175, 85, 168], [140, 188, 186], [86, 74, 40],
];
const valid = new Set(palette.map((_, i) => i + 1));

function reference() {
  const buffer = Buffer.alloc(4 + palette.length * 220, 0);
  buffer.write("ART1");
  palette.forEach((rgb, index) => {
    const start = 4 + index * 220;
    buffer.writeUInt32LE(index + 1, start);
    for (let cell = 0; cell < 72; cell++) {
      const color = cell % 8 < 4 ? rgb : [185, 155, 225];
      buffer.set(color, start + 4 + cell * 3);
    }
  });
  return buffer.buffer;
}

async function grid(width = 1060, firstIsSingle = false) {
  const cards = palette.map((rgb, i) => {
    const x = 130 + (i % 4) * 180;
    const y = 121 + Math.floor(i / 4) * 250;
    const digit = firstIsSingle && i === 0 ? "M147 3L151 1V15" : "M147 4Q147 1 151 1C161 1 148 10 147 14H155";
    return `<g transform="translate(${x} ${y})">
      <circle cx="21" cy="32" r="18" fill="#418B26"/>
      <rect x="20" y="48" width="74" height="154" fill="rgb(${rgb.join(",")})"/>
      <rect x="94" y="48" width="70" height="154" fill="rgb(185,155,225)"/>
      <path d="M128 2L140 14M140 2L128 14${digit}"
        fill="none" stroke="white" stroke-width="1.8"/>
    </g>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1060" height="640">
    <rect width="1060" height="640" fill="#191919"/>${cards.join("")}</svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).resize(width).ensureAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

test("finds a grid inside margins and a shorter last row at different scales", async () => {
  for (const width of [1060, 624, 390]) {
    const missed = [];
    const result = scanRecipeArt(await grid(width), reference(), valid, missed);
    assert.deepEqual(result, [...valid].map(id => ({ id, count: 2 })), "width " + width);
    assert.deepEqual(missed, []);
  }
});

test("two equally good illustrations of one ID are not ambiguous, but a different ID still is", async () => {
  const base = new Uint8Array(reference());
  const index = new Uint8Array(base.length + 220);
  index.set(base);
  index.set(base.subarray(4, 224), base.length);
  const image = await grid();
  assert.deepEqual(scanRecipeArt(image, index.buffer, valid), [...valid].map(id => ({ id, count: 2 })));
  new DataView(index.buffer).setUint32(base.length, 7, true);
  const missed = [];
  assert.deepEqual(scanRecipeArt(image, index.buffer, valid, missed).map(c => c.id), [2, 3, 4, 5, 6, 7]);
  assert.deepEqual(missed, [{ row: 1, column: 1, count: 2 }]);
});

test("merges a single regular copy and two alternate copies into one entry", async () => {
  const index = reference();
  new DataView(index).setUint32(4 + 220, 1, true);
  const result = scanRecipeArt(await grid(1060, true), index, valid);
  assert.deepEqual(result, [{ id: 1, count: 3 }, ...[3, 4, 5, 6, 7].map(id => ({ id, count: 2 }))]);
});

test("omits an ambiguous illustration and reports the location and readable count", async () => {
  const index = reference();
  const pixels = new Uint8Array(index);
  pixels.copyWithin(4 + 220 + 4, 8, 8 + 216);
  const missed = [];
  const result = scanRecipeArt(await grid(), index, valid, missed);
  assert.deepEqual(result.map(item => item.id), [3, 4, 5, 6, 7]);
  assert.deepEqual(missed, [{ row: 1, column: 1, count: 2 }, { row: 1, column: 2, count: 2 }]);
});

test("does not substitute a different card for an invalid ID or exceed three copies", async () => {
  const image = await grid();
  const ids = new Set(valid);
  ids.delete(7);
  assert.deepEqual(scanRecipeArt(image, reference(), ids).map(item => item.id), [1, 2, 3, 4, 5, 6]);
  const index = reference();
  new DataView(index).setUint32(4 + 220, 1, true);
  assert.deepEqual(scanRecipeArt(image, index, valid), []);
});

test("declines a bad reference, tiny cards, and a picture without a grid", async () => {
  const image = await grid();
  assert.deepEqual(scanRecipeArt(image, reference().slice(0, -1), valid), []);
  assert.deepEqual(scanRecipeArt(image, new ArrayBuffer(224), valid), []);
  assert.deepEqual(scanRecipeArt(await grid(264), reference(), valid), []);
  image.data.fill(0);
  assert.deepEqual(scanRecipeArt(image, reference(), valid), []);
});
