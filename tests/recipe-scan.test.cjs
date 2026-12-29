/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { checkRecipe } = require("../src/lib/recipe-scan");
const { catalog } = require("../src/lib/card-catalog");
const { guides } = require("../src/data/deck-guides");
const { parseRecipeQR } = require("../src/lib/recipe-qr");
const { isRecipeFor } = require("../src/lib/deck-recipe");
const { parseBuildCards } = require("../src/lib/member-decks");

test("a recognized QR can be saved with the existing member form and cannot cross classes", () => {
  const recipe = parseRecipeQR(guides["スペルウィッチ"].portal);
  const result = checkRecipe("qr", recipe, "ウィッチ");
  assert.equal(result.total, 40);
  assert.deepEqual(parseBuildCards(JSON.parse(JSON.stringify(result.cards))), result.cards);
  assert.ok(isRecipeFor(result.cards, "ウィッチ"));
  assert.equal(checkRecipe("qr", recipe, "エルフ").source, "error");
  assert.equal(checkRecipe("qr", recipe.slice(1), "ウィッチ").source, "error");
});

test("partial visual matches preserve missing positions, exact counts and card order by cost", () => {
  const cards = [{ id: 11134120, count: 3 }, { id: 10031310, count: 2 }];
  const missing = [{ row: 2, column: 3, count: 1 }];
  const result = checkRecipe("art", cards, "ウィッチ", missing);
  assert.equal(result.source, "art");
  assert.equal(result.total, 5);
  assert.deepEqual(result.missing, missing);
  assert.deepEqual(result.cards, cards.slice().reverse());
  assert.equal(result.names[0], "知恵の輝き");
  assert.equal(checkRecipe("art", cards, "ドラゴン").source, "error");
});

test("invalid visual detections never populate the editor", () => {
  const item = { id: 10031310, count: 3 };
  for (const invalid of [[], [item, item], [{ ...item, id: 99999999 }],
    [{ ...item, id: catalog.cards.find(c => c.token).id }], [{ ...item, count: 4 }],
    [{ ...item, count: 0 }], parseRecipeQR(guides["スペルウィッチ"].portal).map(c => ({ ...c, count: 3 }))]) {
    assert.equal(checkRecipe("art", invalid, "ウィッチ").source, "error");
  }
});

test("local reference includes all regular cards plus styles mapped to their original IDs", async t => {
  const fs = require("node:fs"), path = require("node:path");
  const prepareImages = require("../scripts/prepare-card-images.cjs");
  const prepareReference = require("../scripts/prepare-recipe-art.cjs");
  const root = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "recipe-reference-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  prepareImages(path.join(root, "card-images"));
  await prepareReference(root);
  const data = fs.readFileSync(path.join(root, "recipe-art.bin"));
  assert.equal(data.subarray(0, 4).toString(), "ART1");
  const ids = [];
  for (let offset = 4; offset < data.length; offset += 220) ids.push(data.readUInt32LE(offset));
  const originals = catalog.cards.filter(c => !c.token).map(c => c.id);
  const styles = require("../assets/recipe-styles.json");
  assert.deepEqual(ids, [...originals, ...styles.map(s => s.id)]);
  assert.ok(styles.some(s => s.id === 10031310 && s.hash === "67e55ce3c84f429e99a67e4c6b671cc0"));
  assert.ok(new Set(styles.map(s => s.id)).size < styles.length);
  for (const [i, style] of styles.entries()) {
    assert.ok(originals.includes(style.id));
    const offset = 8 + 220 * (originals.length + i);
    assert.equal(data.subarray(offset, offset + 216).toString("base64"), style.rgb);
  }
  // A pre-style cache can have a newer timestamp than the installed assets.
  fs.truncateSync(path.join(root, "recipe-art.bin"), 4 + 220 * originals.length);
  await prepareReference(root);
  assert.deepEqual(fs.readFileSync(path.join(root, "recipe-art.bin")), data);
});
