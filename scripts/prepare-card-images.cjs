/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { unzipSync } = require("fflate");
const { cards } = require("../src/data/card-index.json");

// Expand repository assets only during build/dev, never in a request handler.
// Use the catalog for output names, not the archive's paths.
function prepareCardImages(output = path.join(__dirname, "../public/card-images")) {
  const source = path.join(__dirname, "../assets/card-images");
  const images = new Map();
  const packs = new Set(cards.map(card => card.pack));
  const archives = fs.readdirSync(source).filter(file => file.endsWith(".zip"));
  assert.equal(archives.length, packs.size, "Unexpected card archive count");
  for (const pack of packs) {
    assert(Number.isSafeInteger(pack) && pack > 0);
    const expected = new Set(cards.filter(card => card.pack === pack).map(card => card.id + ".webp"));
    const files = unzipSync(fs.readFileSync(path.join(source, pack + ".zip")), {
      filter(entry) {
        assert(expected.delete(entry.name) && entry.compression === 0 &&
          entry.originalSize > 12 && entry.originalSize <= 512000, "Invalid card image in pack " + pack);
        return true;
      }
    });
    assert.equal(expected.size, 0, "Incomplete card pack " + pack);
    for (const [name, bytes] of Object.entries(files)) {
      const file = Buffer.from(bytes);
      assert(/^\d+\.webp$/.test(name) && file.toString("ascii", 0, 4) === "RIFF" &&
        file.toString("ascii", 8, 12) === "WEBP" && file.readUInt32LE(4) === file.length - 8,
        "Invalid thumbnail " + name);
      images.set(name, file);
    }
  }
  assert(images.size > 0 && images.size === cards.length, "Missing or duplicate card image");
  fs.mkdirSync(output, { recursive: true });
  assert(fs.lstatSync(output).isDirectory());
  for (const { id } of cards) {
    const name = id + ".webp";
    const target = path.join(output, name);
    if (fs.existsSync(target)) {
      assert(fs.lstatSync(target).isFile());
      if (fs.readFileSync(target).equals(images.get(name))) continue;
    }
    fs.writeFileSync(target, images.get(name));
  }
}
module.exports = prepareCardImages;
