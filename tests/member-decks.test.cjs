/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseBuildCards } = require("../src/lib/member-decks");
const { isRecipeFor, encodeRecipe } = require("../src/lib/deck-recipe");

test("recipes can be partial, count copies only once and stay within 40", () => {
  const cards = Array.from({length: 14}, (_, index) => ({ id: index + 1, count: index === 13 ? 1 : 3 }));
  assert.deepEqual(parseBuildCards([]), []);
  assert.deepEqual(parseBuildCards(cards), cards);
  for (const invalid of [null, {}, [null], [{ id: 1, count: 4 }], [{id: 2, count: 0}],
    [{id: 3, count: 1.5}], [cards[0], cards[0]], [...cards, {id: 15, count: 1}]]) {
    assert.equal(parseBuildCards(invalid), null);
  }
  const elf = [{id: 10012110, count: 1}];
  assert.equal(isRecipeFor(elf, "エルフ"), true);
  assert.equal(isRecipeFor(elf, "ロイヤル"), false);
  assert.equal(isRecipeFor([{id: -1, count: 2}], "エルフ"), false);
});

test("invalid images cannot be submitted as a recipe", async () => {
  assert.equal(await encodeRecipe(new File(["not an image"], "sample.png", {type: "image/png"})), null);
  assert.equal(await encodeRecipe(new File(["<svg></svg>"], "test.svg", {type: "image/svg+xml"})), null);
  assert.equal(await encodeRecipe(new File([new Uint8Array(1024*1024)], "big.jpg", {type: "image/jpeg"})), null);
});
