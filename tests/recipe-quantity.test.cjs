/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const { recipeQuantity } = require("../src/lib/recipe-quantity");

// Synthetic strokes only. No screenshots or installed fonts are needed.
const cross = "M128 2L140 14M140 2L128 14";
const digits = [
  "M147 3L151 1V15",
  "M147 4Q147 1 151 1C161 1 148 10 147 14H155",
  "M147 4Q147 1 151 1C156 1 156 7 149 7C157 6 157 14 151 14Q147 14 147 11",
];

async function draw(path, size) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="36">
    <rect width="180" height="36" fill="#191919"/>
    <path transform="translate(0 9)" d="${path}" fill="none" stroke="white" stroke-width="1.8"/>
  </svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).resize(size).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

test("recognizes the three quantity badges at different scales and offsets", async () => {
  for (const size of [180, 100, 65]) {
    for (const [index, digit] of digits.entries()) {
      const image = await draw(cross + digit, size);
      assert.equal(recipeQuantity(image, 0.5, size / 20 + 0.5, size), index + 1, `width ${size}, ×${index + 1}`);
    }
  }
});

test("abstains when the mark or the digit is missing, too small or cropped", async () => {
  for (const path of [cross, ...digits]) {
    assert.equal(recipeQuantity(await draw(path, 180), 0, 9, 180), null);
  }
  assert.equal(recipeQuantity(await draw(cross + digits[0], 50), 0, 2.5, 50), null);
  assert.equal(recipeQuantity(await draw(cross + digits[1], 180), 40, 9, 180), null);
});
