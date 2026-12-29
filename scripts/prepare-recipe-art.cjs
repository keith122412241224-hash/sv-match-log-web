/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const { cards } = require("../src/data/card-index.json");

// Derive a compact colour signature from each local thumbnail at build time.
// ART1: repeated uint32 LE card ID + 8 × 9 RGB means. See recipe-art.ts.
async function signature(id, image) {
  const { data, info } = await image
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  assert(info.width === 318 && info.channels === 3 && info.height === 412, "Unexpected card thumbnail");
  const record = Buffer.alloc(4 + 8 * 9 * 3);
  record.writeUInt32LE(id);
  let offset = 4;
  // Omit the border, cost, name and attack/defence values.
  for (let y = 88; y < 349; y += 29) {
    for (let x = 48; x < 280; x += 29) {
      const sum = [0, 0, 0];
      for (let j = y; j < y + 29; j++) {
        let pixel = (j * info.width + x) * 3;
        for (let i = 0; i < 29; i++) {
          sum[0] += data[pixel++];
          sum[1] += data[pixel++];
          sum[2] += data[pixel++];
        }
      }
      for (const channel of sum) record[offset++] = Math.round(channel / (29 * 29));
    }
  }
  return record;
}

async function prepareRecipeArt(root = path.join(__dirname, "../public")) {
  const directory = path.join(root, "card-images");
  const members = cards.filter(card => !card.token);
  const target = path.join(root, "recipe-art.bin");
  const stylesFile = path.join(__dirname, "../assets/recipe-styles.json");
  const styles = JSON.parse(fs.readFileSync(stylesFile, "utf8"));
  const ids = new Set(members.map(card => card.id));
  const seen = new Set();
  const extra = styles.map(({ id, hash, rgb }) => {
    assert(ids.has(id) && /^[a-f0-9]{32}$/.test(hash) && !seen.has(hash), "Invalid recipe style");
    seen.add(hash);
    const record = Buffer.alloc(220);
    record.writeUInt32LE(id);
    assert(/^[A-Za-z0-9+/]{288}$/.test(rgb), "Invalid recipe style signature");
    record.write(rgb, 4, "base64");
    return record;
  });
  // Next may read its config repeatedly during development. Rebuild on
  // catalog, generator or source image changes, not on every invocation.
  if (fs.existsSync(target)) {
    const { mtimeMs, size } = fs.statSync(target);
    const inputs = [__filename, stylesFile, require.resolve("../src/data/card-index.json"),
      ...members.map(card => path.join(directory, card.id + ".webp"))];
    if (size === 4 + 220 * (members.length + extra.length) && inputs.every(file => fs.statSync(file).mtimeMs <= mtimeMs)) return;
  }
  const parts = [Buffer.from("ART1")];
  for (let i = 0; i < members.length; i += 4) {
    parts.push(...await Promise.all(members.slice(i, i + 4).map(card =>
      signature(card.id, sharp(path.join(directory, card.id + ".webp"))))));
  }
  fs.writeFileSync(target, Buffer.concat([...parts, ...extra]));
}

module.exports = prepareRecipeArt;
module.exports.signature = signature;
