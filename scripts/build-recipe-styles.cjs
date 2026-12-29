/* eslint-disable @typescript-eslint/no-require-imports */
// Offline maintenance only. See docs/card-search.md for the source snapshot.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const { cards } = require("../src/data/card-index.json");
const { signature } = require("./prepare-recipe-art.cjs");

async function main() {
  const [snapshot, originals] = process.argv.slice(2);
  assert(snapshot && originals, "Usage: node scripts/build-recipe-styles.cjs <snapshot> <style-png-dir>");
  const remaining = new Map(cards.filter(c => !c.token).map(c => [c.id, c.name]));
  const expected = remaining.size;
  const styles = new Map();
  for (let offset = 0; offset < expected; offset += 30) {
    const file = path.join(snapshot, "page" + offset + ".json");
    const { data_headers: headers, data } = JSON.parse(fs.readFileSync(file, "utf8"));
    assert(headers.result_code === 1 && [null, 0].includes(data.result_error_code), "Portal error " + file);
    assert(data.count === expected && data.sort_card_id_list.length === Math.min(30, expected - offset),
      "Snapshot does not match the card catalog " + file);
    for (const id of data.sort_card_id_list) {
      const card = data.card_details[id];
      assert(card.common.card_id === id && remaining.get(id) === card.common.name && remaining.delete(id),
        "Unexpected card ID or name " + id);
      assert(Array.isArray(card.style_card_list), "Missing style list " + id);
      for (const { hash } of card.style_card_list) {
        assert(/^[a-f0-9]{32}$/.test(hash) && !styles.has(hash), "Invalid or duplicate style");
        styles.set(hash, id);
      }
    }
  }
  assert(!remaining.size && styles.size, "Incomplete card snapshot");
  const result = [];
  for (const [hash, id] of styles) {
    const file = path.join(originals, hash + ".png");
    assert(fs.lstatSync(file).isFile(), "Expected a regular PNG file " + hash);
    const input = sharp(file, { limitInputPixels: 530 * 687 });
    const { width, height, format } = await input.metadata();
    assert(format === "png" && width === 530 && height === 687, "Unexpected image " + hash);
    const row = await signature(id, input.resize({ width: 318 }));
    result.push({ id, hash, rgb: row.subarray(4).toString("base64") });
  }
  result.sort((a, b) => a.id - b.id || a.hash.localeCompare(b.hash));
  const target = path.join(__dirname, "../assets/recipe-styles.json");
  fs.writeFileSync(target, "[\n" + result.map(s => "  " + JSON.stringify(s)).join(",\n") + "\n]\n");
  console.log("Updated", result.length, "styles for", new Set(styles.values()).size, "cards");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
