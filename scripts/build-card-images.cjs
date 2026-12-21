/* eslint-disable @typescript-eslint/no-require-imports */
// Offline: node scripts/build-card-images.cjs <snapshot> <original-png-dir> [output-dir]
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const { zipSync } = require("fflate");
const { cards } = require("../src/data/card-index.json");

const PAGE = 30;

function sources(snapshot, originals) {
  const pending = new Set(cards.map(card => card.id));
  assert(pending.size > 0 && pending.size === cards.length, "Empty index or duplicate card ID");
  const hashes = new Set();
  const jobs = [];
  for (let offset = 0; offset < cards.length; offset += PAGE) {
    const file = path.join(snapshot, "token" + offset + ".json");
    const { data_headers: headers, data } = JSON.parse(fs.readFileSync(file, "utf8"));
    assert(headers.result_code === 1 && [null, 0].includes(data.result_error_code), "Portal error in " + file);
    const ids = data.sort_card_id_list;
    assert(data.count === cards.length && Array.isArray(ids) &&
      ids.length === Math.min(PAGE, cards.length - offset), "Snapshot size mismatch in " + file);
    // card_details can also include related cards. Only use the listed IDs.
    for (const id of ids) {
      assert(Number.isSafeInteger(id) && id > 0 && pending.delete(id), "Invalid or duplicate ID in " + file);
      const common = data.card_details[id]?.common;
      assert(common?.card_id === id, "Mismatched ID for " + id);
      const hash = common.card_image_hash;
      assert(typeof hash === "string" && /^[0-9a-f]{32}$/.test(hash) && !hashes.has(hash),
        "Invalid or duplicate image key for " + id);
      hashes.add(hash);
      const input = path.join(originals, hash + ".png");
      assert(fs.lstatSync(input).isFile(), "Expected a regular PNG file for " + id);
      jobs.push({ id, input });
    }
  }
  assert.equal(pending.size, 0, "Incomplete snapshot");
  return jobs;
}

async function thumbnail({ id, input }) {
  const image = sharp(input, { limitInputPixels: 530 * 687 });
  const meta = await image.metadata();
  assert(meta.format === "png" && meta.width === 530 && meta.height === 687 && meta.hasAlpha,
    "Unexpected original for " + id);
  // Specifying only width keeps the entire frame, including its transparent edges.
  return image.resize({ width: 318 }).webp({ quality: 79, effort: 4 }).toBuffer();
}

async function main() {
  const [snapshot, originals, output = path.join(__dirname, "../assets/card-images")] = process.argv.slice(2);
  assert(snapshot && originals && process.argv.length <= 5,
    "Usage: node scripts/build-card-images.cjs <snapshot> <original-png-dir> [output-dir]");
  const jobs = sources(snapshot, originals);
  fs.mkdirSync(output, { recursive: true });
  assert(fs.lstatSync(output).isDirectory(), "Expected a regular output directory");
  const temp = fs.mkdtempSync(path.join(output, ".build-"));
  try {
    // Finish decoding the entire snapshot before replacing any existing thumbnails.
    for (let i = 0; i < jobs.length; i += 4) {
      const batch = jobs.slice(i, i + 4);
      const images = await Promise.all(batch.map(thumbnail));
      batch.forEach(({ id }, j) => fs.writeFileSync(path.join(temp, id + ".webp"), images[j]));
    }
    // Stable entry order and date keep unchanged packs byte-identical.
    for (const pack of new Set(cards.map(card => card.pack))) {
      assert(Number.isSafeInteger(pack) && pack > 0);
      const files = {};
      const members = cards.filter(card => card.pack === pack).sort((a, b) => a.id - b.id);
      for (const { id } of members) {
        files[id + ".webp"] = fs.readFileSync(path.join(temp, id + ".webp"));
      }
      const name = pack + ".zip";
      const bundle = zipSync(files, { level: 0, mtime: new Date(2000, 0, 1) });
      fs.writeFileSync(path.join(temp, name), bundle);
      fs.renameSync(path.join(temp, name), path.join(output, name));
    }
    console.log(jobs.length + " card images written to " + output);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
