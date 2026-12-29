/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseRecipeQR, scanRecipeQR } = require("../src/lib/recipe-qr");
const { guides } = require("../src/data/deck-guides");

const prefix = "https://shadowverse-wb.com/ja/deck/detail/?hash=";
const group = "cEZs.cY5s.cEpU.cdEI.cdES.cYLU.cc-M.cdTm.cdH6.cdTw.cdE8.cdjE.cc-W";
const hash = "1.2." + Array(3).fill(group).join(".") + ".cdjO";
const payload = prefix + hash;

test("official links match the IDs and copy counts in each published deck and variant", () => {
  for (const [name, guide] of Object.entries(guides)) {
    for (const { portal, recipe } of [guide, guide.variant].filter(Boolean)) {
      const result = parseRecipeQR(portal);
      assert.ok(result, name);
      assert.deepEqual(result.map(c => [c.id, c.count]).sort(), recipe.slice().sort(), name);
    }
  }
});

test("Deck Portal QR merges non-contiguous copies and accepts the share format", () => {
  const cards = parseRecipeQR(payload);
  assert.equal(cards.length, 14);
  assert.deepEqual(cards[0], { id: 10021110, count: 3 });
  assert.deepEqual(cards.at(-1), { id: 10124120, count: 1 });
  assert.deepEqual(parseRecipeQR("https://shadowverse-wb.com/web/Deck/share?lang=ja&hash=" +
    hash.replace(/^1\./, "2.")), cards);
});

test("unrelated, ambiguous, malformed, mixed-class and over-limit data cannot populate a recipe", () => {
  for (const invalid of [
    "", hash, payload.replace("https:", "http:"), payload.replace(".com/", ".com.example/"),
    payload.replace(".com/", ".com@example.test/"), payload.replace("/detail/", "/search/"),
    payload + "#" + hash, payload + "&hash=" + hash, payload + ".cdjO", payload.slice(0, -5),
    payload.replace("cEZs", "0000"), payload.replace("cEZs", "cCQM"), payload.replace("1.2.", "1.8."),
    payload.replace("cdjO", "cEZs"), payload.replace("cdjO", "c?jO"), payload + "&x=" + "x".repeat(2048)
  ]) assert.equal(parseRecipeQR(invalid), null);
});

// Synthetic version 10-L QR matrix for the test payload. Each bit represents
// a module in row-major order. This fixture needs no photos or QR encoder.
const matrix = Buffer.from("/qx2xoyzP8E1Kv+wOJButL2A6hbLt1OEMCdGJduoB1P8OVLsET7pGLqRB/qqqqqqqv4AvCbE/o0A8qTW/gXmTryFK0/Gtui3tVW/L1yNfYP6ADVr1Ikke65T10NSwJjBJtKjQXlIloh4xYXoxe2xO4WO74/EkON5dDCn8AqQI6f4/BOcPiZqWjbuVYuSGSahzGbjeEq2aiQZcGdEV8srZh4BqA647isLcLoBcjdpFy4nwORgjhohzjx79T6vpaJ+ARnDDFzpccGrixq/Ufq+RaS5Fcb0ab7J0fnpa/0aLg1u8YnDY5DehxT2UGA3IlOIPnlT7vQebXqe6wHegp2NYbu2Jl/R5ycdotKZrHbAmtrXZIF8gmsDzvGRHxh8WwrASIFfVv4t2rwwC17HtK7j3rXwxAaBTM0QmiqsOEzlf0R2jkOkBGeLAp/ZU6SB2Kfywe5GULviAk+5fzo2+QBcvpFtCkQ/kpdKh/RqUEqd5Fy5UeugYdf5J9/d11uMqYL3iusvQFW0VxEFy9m5dTnB/rhOEhKiTAA=", "base64");

function fixture(pitch, crop) {
  const size = pitch * 71;
  const width = crop ? size : 1920, height = crop ? size : 900;
  const left = crop ? 0 : 1350, top = crop ? 0 : 34;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = Math.floor(x / pitch) - 7, j = Math.floor(y / pitch) - 7;
      const bit = j * 57 + i;
      const black = i >= 0 && i < 57 && j >= 0 && j < 57 && (matrix[bit >> 3] & (128 >> (bit % 8)));
      const offset = ((top + y) * width + left + x) * 4;
      data.fill(black ? 15 : 245, offset, offset + 3);
      data[offset + 3] = 255;
    }
  }
  return { width, height, data };
}

test("local pixel scan reads small framed and cropped QR codes, and ignores blank images", () => {
  for (const pixels of [fixture(2, false), fixture(4, true)]) {
    assert.deepEqual(scanRecipeQR(pixels), parseRecipeQR(payload));
  }
  const blank = fixture(2, true);
  blank.data.fill(255);
  assert.equal(scanRecipeQR(blank), null);
});
