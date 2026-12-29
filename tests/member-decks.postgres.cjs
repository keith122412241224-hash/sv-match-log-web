/* eslint-disable @typescript-eslint/no-require-imports */
// Local PGlite, real actions, image handler, SQL and policies. No service connection.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const sharp = require("sharp");
const { setup } = require("./match-mutations-db.cjs");

test("a member's builds, recipes, settings and links stay private, including from other admins", async t => {
  const { db, claim, Query, ids } = await setup();
  t.after(() => db.close());
  let user;
  async function signIn(id) { user = { id, is_anonymous: false }; await claim(id); }
  class DeckQuery extends Query {
    abortSignal() { return this; }
    async execute() {
      if (typeof this.single === "function") this.single = false;
      return super.execute();
    }
    async single() {
      const result = await this.maybeSingle();
      return result.data || result.error ? result : { error: { code: "PGRST116" } };
    }
  }
  const client = {
    from: table => new DeckQuery(table),
    auth: { getUser: async () => ({ data: { user } }) },
    async rpc(fn, { p_deck, p_favorite, p_build }) {
      assert.equal(fn, "set_member_deck");
      try {
        await db.query("select public.set_member_deck($1,$2,$3)", [p_deck, p_favorite, p_build]);
        return { error: null };
      } catch (error) { return { error }; }
    }
  };
  t.mock.method(require("../src/lib/supabase/server"), "createSupabaseServerClient", async () => client);
  t.mock.method(require("next/cache"), "revalidatePath", () => {});
  const { saveDeckBuild, setDeckFavorite, setActiveBuild, setBuildArchived } = require("../src/app/decks/actions");
  const { getMemberDeckState } = require("../src/lib/member-decks-server");
  const { GET } = require("../src/app/api/my-deck-image/[id]/route");
  const recipe = (name, id) => {
    const form = new FormData();
    form.set("name", name);
    form.set("archetype_id", ids.arch);
    if (id) form.set("id", id);
    return form;
  };
  await signIn(ids.b);
  const saved = await saveDeckBuild(recipe("  調整前  "));
  assert.equal(saved.ok, true, saved.message);
  assert.equal(saved.state.builds[0].name, "調整前");
  const id = saved.buildId;
  const image = () => GET(new Request("https://example.test/"), { params: Promise.resolve({ id }) });
  assert.equal((await image()).status, 404);
  assert.equal((await setDeckFavorite(ids.arch, true)).state.active[ids.arch], id);
  assert.equal((await saveDeckBuild(recipe("調整前"))).ok, false);
  const form = recipe("調整中", id);
  const cards = [{ id: 10012110, count: 2 }];
  form.set("cards", JSON.stringify(cards));
  const png = await sharp({ create: { width: 600, height: 300, channels: 3, background: "red" } })
    .withMetadata().png().toBuffer();
  form.set("image", new File([png], "recipe.png", { type: "image/png" }));
  const updated = await saveDeckBuild(form);
  assert.equal(updated.ok, true, updated.message);
  assert.deepEqual(updated.state.builds[0].cards, cards);
  assert.equal(updated.state.builds[0].has_image, true);
  assert.equal("recipe_image" in updated.state.builds[0], false);
  assert.deepEqual((await getMemberDeckState(false)).builds[0].cards, []);
  const response = await image();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Type"), "image/webp");
  assert.match(response.headers.get("Cache-Control"), /no-store/);
  const info = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
  assert.equal(info.format, "webp");
  assert.equal(info.exif, undefined);
  const build2 = (await saveDeckBuild(recipe("変更版"))).buildId;
  assert.equal((await setDeckFavorite(ids.arch, false)).state.active[ids.arch], build2);
  assert.equal((await setActiveBuild(ids.arch, null)).state.active[ids.arch], null);
  assert.equal((await setActiveBuild(ids.arch, id)).state.active[ids.arch], id);
  assert.equal((await setActiveBuild(ids.arch2, id)).ok, false);
  assert.equal((await setBuildArchived(id, true)).state.active[ids.arch], null);
  assert.equal((await setActiveBuild(ids.arch, id)).ok, false);
  assert.equal((await setBuildArchived(id, false)).ok, true);
  await db.query("insert into match_builds(match_id,archetype_id,build_id) values($1,$2,$3)", [ids.other, ids.arch, id]);
  await assert.rejects(db.query("insert into match_builds(match_id,archetype_id,build_id) values($1,$2,$3)", [ids.match, ids.arch, id]));
  await signIn(ids.a);
  assert.deepEqual((await getMemberDeckState()).builds, []);
  assert.equal((await setActiveBuild(ids.arch, id)).ok, false);
  assert.equal((await setBuildArchived(id, true)).ok, false);
  assert.equal((await saveDeckBuild(recipe("不許可", id))).ok, false);
  assert.equal((await image()).status, 404);
  assert.equal((await db.query("select count(*) from public.match_builds")).rows[0].count, 0);
  assert.equal((await db.query("select count(*) from public.member_deck_settings")).rows[0].count, 0);
  await assert.rejects(db.query("insert into deck_builds(archetype_id,name,user_id) values($1,'x',$2)", [ids.arch, ids.b]));
  await db.query("update deck_archetypes set is_active=false where id=$1", [ids.arch]);
  await signIn(ids.b);
  assert.equal((await getMemberDeckState()).inactiveDecks[0].id, ids.arch);
  assert.equal((await saveDeckBuild(recipe("過去環境"))).ok, false);
  const remove = recipe("変更済", id);
  remove.set("remove_image","1");
  assert.equal((await saveDeckBuild(remove)).ok, true);
  assert.equal((await image()).status, 404);
  user.is_anonymous = true;
  await db.exec("select set_config('request.jwt.claims','{\"is_anonymous\":true}',false)");
  assert.equal((await saveDeckBuild(recipe("匿名"))).ok, false);
  await assert.rejects(db.query("insert into deck_builds(archetype_id,name) values($1,'匿名')", [ids.arch2]));
  assert.equal((await db.query("select count(*) from deck_builds")).rows[0].count, 0);
  await claim(null);
  await assert.rejects(db.query("select * from public.deck_builds"));
});
