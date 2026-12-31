/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { encounterShortcuts } = require("../src/components/DeckSelectDialog");
const { GET } = require("../src/app/api/matches/encounters/route");
const server = require("../src/lib/supabase/server");

test("opponent shortcuts use selectable IDs and preserve published ranks across missing or ambiguous decks", () => {
  const decks = ["B", "D", "C", "B", "E", "F"].map((name, id) => ({ name, id: String(id), class_name: "エルフ" }));
  const ranks = ["A", "B", "C", "D", "E", "F"].map((name, i) => ({ name, rate: 20 - i }));
  assert.deepEqual(encounterShortcuts(decks, ranks), [
    { deck: decks[2], rank: 3, rate: 18 }, { deck: decks[1], rank: 4, rate: 17 }, { deck: decks[4], rank: 5, rate: 16 }
  ]);
  assert.deepEqual(encounterShortcuts(decks, [ranks[2], ranks[2]]), []);
  assert.deepEqual(encounterShortcuts(decks, []), []);
});

test("opponent API exposes only the same validated public encounters as /meta and fails closed", async t => {
  const environmentName = "対象環境", encounters = [{ name: "A", rate: 23.45 }];
  const meta = { environmentName, encounters, periodStart: "2026-12-24T15:00:00Z",
    periodEnd: "2026-12-30T15:00:00Z", updatedAt: "2026-12-30T15:04:00Z",
    totalMatches: 120, wins: [{ name: "B", rate: 50 }] };
  let data = meta;
  const rpc = t.mock.fn(() => ({ abortSignal: async () => ({ data, error: null }) }));
  t.mock.method(server, "createSupabaseServerClient", async () => ({ rpc }));
  const response = await GET();
  assert.match(response.headers.get("Cache-Control"), /no-store/);
  assert.deepEqual(await response.json(), { environmentName, encounters });
  assert.deepEqual(rpc.mock.calls.map(call => call.arguments), [["get_current_public_meta"]]);
  for (data of [{ environmentName }, { ...meta, totalMatches: 2 }, null]) {
    assert.equal(await (await GET()).json(), null);
  }
});
