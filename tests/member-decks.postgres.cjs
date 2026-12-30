/* eslint-disable @typescript-eslint/no-require-imports */
// Local PGlite, real actions, image handler, SQL and policies. No service connection.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const sharp = require("sharp");
const { buildEditForm } = require("../src/lib/member-decks");
const { setup } = require("./match-mutations-db.cjs");

test("a member's builds, recipes, settings and links stay private, including from other admins", async t => {
  const { db, claim, Query, ids } = await setup();
  t.after(() => db.close());
  let user;
  async function signIn(id) { user = { id, is_anonymous: false }; await claim(id); }
  let blockVersion = false;
  let versionQueries = 0;
  class DeckQuery extends Query {
    abortSignal() { return this; }
    async execute() {
      if (this.table === "deck_builds" && this.cols.split(",").includes("xmin")) {
        versionQueries++;
        if (blockVersion) return { data: null, error: { code: "PGRST204" }, status: 400 };
      }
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
    form.set(id ? "edited_name" : "name", name);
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
  form.set("revision", String(saved.state.builds[0].revision));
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
  // Two devices opened the same recipe. Device A updates 2 to 3 and
  // replaces its image. Device B has only changed the build name.
  const before = updated.state.builds[0];
  const rename = buildEditForm(ids.arch, before, "端末B", before.cards, undefined);
  assert.deepEqual([...rename.keys()], ["archetype_id", "id", "revision", "edited_name"]);
  const blue = await sharp({ create: { width: 600, height: 300, channels: 3, background: "blue" } }).png().toBuffer();
  const three = [{ id: 10012110, count: 3 }];
  const changeRecipe = buildEditForm(ids.arch, before, before.name, three, new File([blue], "blue.png", { type: "image/png" }));
  assert.equal(changeRecipe.has("edited_name"), false);
  const deviceA = await saveDeckBuild(changeRecipe);
  assert.equal(deviceA.ok, true, deviceA.message);
  const bytes = async () => Buffer.from(await (await image()).arrayBuffer());
  const blueWebp = await bytes();
  const stale = await saveDeckBuild(rename);
  assert.equal(stale.ok, false);
  assert.deepEqual(stale.conflict, deviceA.state);
  const current = stale.conflict.builds[0];
  assert.match(current.revision, /^[1-9][0-9]*$/);
  assert.notEqual(current.revision, before.revision);
  assert.deepEqual(current.cards, three);
  assert.equal(current.name, before.name);
  const removeOld = buildEditForm(ids.arch, before, before.name, before.cards, null);
  assert.equal((await saveDeckBuild(removeOld)).ok, false);
  assert.deepEqual(await bytes(), blueWebp);
  // The reviewed name-only retry must never change the new cards or photo.
  const reviewed = buildEditForm(ids.arch, current, "端末B", current.cards, undefined);
  const renamed = await saveDeckBuild(reviewed);
  assert.equal(renamed.ok, true, renamed.message);
  assert.equal(renamed.state.builds[0].name, "端末B");
  assert.deepEqual(renamed.state.builds[0].cards, three);
  assert.deepEqual(await bytes(), blueWebp);
  // A further update during review is also a conflict. Older clients lacking
  // an edit revision must not overwrite anything either.
  const other = buildEditForm(ids.arch, current, "別の名前", current.cards, undefined);
  assert.deepEqual((await saveDeckBuild(other)).conflict, renamed.state);
  assert.equal((await saveDeckBuild(recipe("版なし", id))).ok, false);
  assert.deepEqual((await getMemberDeckState()).builds[0], renamed.state.builds[0]);
  const oldForm = new FormData();
  oldForm.set("name", "旧画面");
  oldForm.set("archetype_id", ids.arch);
  oldForm.set("id", id);
  oldForm.set("cards", "[]");
  assert.equal((await saveDeckBuild(oldForm)).ok, false);
  assert.deepEqual((await getMemberDeckState()).builds[0], renamed.state.builds[0]);
  // Unsupported REST system columns do not suppress the list, favorites or
  // match picker. Never replace the versioned update with a blind retry.
  blockVersion = true;
  const readOnly = await getMemberDeckState();
  assert.deepEqual(readOnly.builds[0], { ...renamed.state.builds[0], revision: null });
  assert.deepEqual(readOnly.favorites, [ids.arch]);
  assert.equal((await saveDeckBuild(buildEditForm(ids.arch, readOnly.builds[0], "読取専用", [], null))).ok, false);
  versionQueries = 0;
  assert.equal((await getMemberDeckState(false)).builds[0].id, id);
  assert.equal(versionQueries, 0);
  blockVersion = false;
  assert.deepEqual((await getMemberDeckState()).builds[0], renamed.state.builds[0]);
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
  const wrongAccount = await saveDeckBuild(rename);
  assert.equal(wrongAccount.ok, false);
  assert.equal(wrongAccount.conflict, undefined);
  assert.equal((await image()).status, 404);
  assert.equal((await db.query("select count(*) from public.match_builds")).rows[0].count, 0);
  assert.equal((await db.query("select count(*) from public.member_deck_settings")).rows[0].count, 0);
  await assert.rejects(db.query("insert into deck_builds(archetype_id,name,user_id) values($1,'x',$2)", [ids.arch, ids.b]));
  await db.query("update deck_archetypes set is_active=false where id=$1", [ids.arch]);
  await signIn(ids.b);
  assert.equal((await getMemberDeckState()).inactiveDecks[0].id, ids.arch);
  assert.equal((await saveDeckBuild(recipe("過去環境"))).ok, false);
  const remove = recipe("変更済", id);
  remove.set("revision", String((await getMemberDeckState()).builds.find(build => build.id === id).revision));
  remove.set("remove_image","1");
  assert.equal((await saveDeckBuild(remove)).ok, true);
  assert.equal((await image()).status, 404);
  assert.deepEqual((await getMemberDeckState()).builds.find(build => build.id === id).cards, three);
  const loggedInUser = user;
  user = null;
  await claim(null);
  assert.equal((await saveDeckBuild(rename)).ok, false);
  assert.deepEqual((await getMemberDeckState()).builds, []);
  user = loggedInUser;
  await claim(ids.b);
  user.is_anonymous = true;
  await db.exec("select set_config('request.jwt.claims','{\"is_anonymous\":true}',false)");
  assert.equal((await saveDeckBuild(recipe("匿名"))).ok, false);
  await assert.rejects(db.query("insert into deck_builds(archetype_id,name) values($1,'匿名')", [ids.arch2]));
  assert.equal((await db.query("select count(*) from deck_builds")).rows[0].count, 0);
  await claim(null);
  await assert.rejects(db.query("select * from public.deck_builds"));
});

test("build versions accept decimal string and numeric xid, reject missing or malformed values", () => {
  const { buildXid } = require("../src/lib/member-decks-server");
  for (const value of ["3", 3, "2147483648", 4294967295]) assert.equal(buildXid(value), String(value));
  for (const value of [null, undefined, 2, " 12", "1e4", "4294967296", "7.3", "01", "-3", {}, []]) assert.equal(buildXid(value), null);
});
