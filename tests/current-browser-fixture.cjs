/* eslint-disable @typescript-eslint/no-require-imports */
// In-memory HTTP boundary. SQL behaviour is covered separately by integration tests.
const assert = require('node:assert/strict');
const http = require('node:http');
const { analysisFixture } = require('./analysis-browser-fixture.cjs');
const { periodFixture } = require('./period-report-fixture.cjs');
const { id, dashboard } = require('./environment-dashboard-v4-fixture.cjs');

const env = { id: id(1), name: '動作確認用環境', created_at: '2026-09-01T00:00:00Z', allow_match_input: true };
const user = { id: id(90), aud: 'authenticated', role: 'authenticated', email: 'fixture@example.test',
  is_anonymous: false, app_metadata: {}, user_metadata: {} };
const decks = [
  ['人形AFネメシス', 'ネメシス'], ['ランプドラゴン', 'ドラゴン'],
  ['スペルウィッチ', 'ウィッチ'], ['テンポエルフ', 'エルフ']
].map(([name, class_name], index) => ({ id: id([12,10,11,13][index]), name, class_name, is_active: true, sort_order: index }));
const [a,b,c,d] = decks;
// Previously stored decks, cached rankings and publications predate the rename.
const oldA = { ...a, name: 'アーティファクトネメシス' };
const classes = ['エルフ','ロイヤル','ウィッチ','ドラゴン','ナイトメア','ビショップ','ネメシス'];
const others = classes.map((class_name, index) => ({
  id:id(200 + index), name:'その他' + class_name, class_name, is_active:true, is_other:true, sort_order:999
}));

function game(i, mine, opp, win, played_at, first = true) {
  return {
    id: id(i + 100), user_id: user.id, environment_id: env.id,
    my_deck_id: mine.id, opponent_deck_id: opp.id, my_archetype_id: mine.id, opponent_archetype_id: opp.id,
    my_deck: mine === a ? oldA : mine, opponent_deck: opp === a ? oldA : opp, result: win ? 'win' : 'lose', turn_order: first ? 'first' : 'second',
    played_at, environment: { name: env.name }
  };
}
// Same two-way 20-match sample as the original period-report smoke.
const reportRows = Array.from({ length: 20 }, (_, i) =>
  game(i, i < 10 ? a : b, i < 10 ? b : a, i < 5 || i >= 17, '2026-09-05T01:00:00.000Z'));

function sample() {
  const day = 86400000, offset = 9 * 3600000;
  const now = Date.now();
  const start = Math.floor((now + offset) / day) * day - offset;
  const step = Math.max(1, Math.floor((now - start) / 26));
  const rows = Array.from({ length: 30 }, (_, i) => {
    // The latest match is a mirror just after the evaluation. A vs B: 6/10 first, 2/9 second.
    const played = i < 25 ? start + (25 - i) * step : start - (i - 24) * 60000;
    return game(i, a, i === 0 ? a : i <= 19 ? b : i <= 22 ? c : d, i <= 6 || i === 11 || i === 12 || i >= 22,
      new Date(played).toISOString(), i <= 10 || i > 19);
  });
  const asOf = new Date(Date.parse(rows[0].played_at) - 1).toISOString();
  const snapshot = {
    environmentId: env.id, environmentName: env.name, asOf, periodStart: new Date(start - day).toISOString(), matchCount: 100,
    decks: decks.map((deck,i) => ({ deckId: deck.id, name: deck === a ? oldA.name : deck.name, className: deck.class_name, encounterRate: 40 - i*10, winRate: 50 })),
    pairs: [{ a: b.id, b: a.id, count: 20, winRate: 35 }, { a: c.id, b: a.id, count: 10, winRate: 60 }]
  };
  const evaluation = {
    overview: { facts: '合成データです。' },
    decks: decks.map((deck,i) => ({ deckId: deck.id, tier: i + 1, reason: '合成評価' })),
    pairs: snapshot.pairs.map(({a,b}, i) => ({ a, b, rating: i ? 1 : -2, reason: '合成評価' }))
  };
  const edition = { run_id: id(88), as_of: asOf, published_at: asOf, payload: { snapshot, evaluation, previousTiers: {} } };
  return { rows, edition };
}

function home(rows, limit) {
  const wins = games => games.filter(r => r.result === 'win').length;
  const rate = games => games.length ? 100 * wins(games) / games.length : null;
  return { summary: { total: rows.length, wins: wins(rows), winRate: rate(rows),
    firstWinRate: rate(rows.filter(r => r.turn_order === 'first')), secondWinRate: rate(rows.filter(r => r.turn_order === 'second')) },
    recent: rows.slice(0, limit).map(({id,played_at,environment,my_deck,opponent_deck,turn_order,result}) =>
      ({id,played_at,environment,my_deck,opponent_deck,turn_order,result})) };
}

function usage(days, empty) {
  // At this instant it is already January 1 in Japan. Keep the partial day separate.
  const asOf = '2026-12-31T15:30:00.000Z';
  const daily = Array.from({ length: days }, (_, i) => ({
    date: new Date(Date.UTC(2027, 0, 1 - days + i)).toISOString().slice(0, 10),
    users: empty ? 0 : 5 + (i % 7) * 2,
    matches: empty ? 0 : 70 + (i % 7) * 10 + Number(i === 0),
    first: empty ? 0 : Number(i % 3 === 2)
  }));
  const zero = { users: 0, matches: 0, first: 0, continuing: 0, returning: 0, multiDay: 0, fourDays: 0 };
  const first = Math.floor(days / 3);
  const otherDecks = classes.map((className,i) => ({
    className, my:empty ? 0 : i, myTotal:empty ? 0 : 10, opponent:empty || !i ? 0 : 1, opponentTotal:empty || !i ? 0 : 20
  }));
  return { days, asOf, daily, otherDecks, today: empty ? { users: 0, matches: 0 } : { users: 3, matches: 12 },
    current: empty ? zero : { users: 24 + first, matches: daily.reduce((sum, row) => sum + row.matches, 0),
      first, continuing: 20, returning: 4, multiDay: 18, fourDays: 12 },
    previous: empty ? zero : { users: 37, matches: 1201, first: 10, continuing: 17, returning: 10, multiDay: 23, fourDays: 13 }
  };
}

function currentFixture() {
  const { rows, edition } = sample();
  const state = { admin: false, published: true, unavailable: false, calls: [], unexpected: [], usageDays: [], usageMode: 'normal',
    periodStart: edition.payload.snapshot.periodStart, asOf: edition.as_of, personalAsOf: null };
  const api = http.createServer(async (req, res) => {
    res.setHeader('Content-Type','application/json');
    const url = new URL(req.url, 'http://127.0.0.1');
    const name = url.pathname.split('/').at(-1);
    const send = (value, status = 200) => { res.writeHead(status); res.end(JSON.stringify(value)); };
    state.calls.push(name);
    try {
      if (req.method === 'POST' && url.pathname.startsWith('/rest/v1/rpc/')) {
        let body = ''; for await (const part of req) body += part;
        const params = JSON.parse(body || '{}');
        if (name === 'get_admin_usage_summary') {
          assert.ok(state.admin);
          assert.deepEqual(Object.keys(params), ['p_days']);
          assert.ok([7, 28, 90].includes(params.p_days));
          state.usageDays.push(params.p_days);
          if (state.usageMode === 'error') return send({ message: 'synthetic private error' }, 400);
          return send(usage(params.p_days, state.usageMode === 'empty'));
        }
        if (name === 'get_period_report_aggregates_v1') return send(periodFixture(reportRows, params));
        if (name === 'get_home_dashboard') return send(home(rows, params.p_limit));
        if (name === 'get_current_public_environment_tiers' || name === 'get_current_public_environment_matchups') {
          const { periodStart, asOf } = edition.payload.snapshot;
          const published = { environmentName: env.name, periodStart, periodEnd: asOf, publishedAt: asOf,
            decks: [oldA.name, '人形ネメシス'].map((name, i) => ({ name, className: 'ネメシス', tier: i + 1 })) };
          return send(name.endsWith('_tiers') ? published : { ...published, pairs: [{ a: 0, b: 1, rating: 1 }] });
        }
        if (name === 'get_current_public_meta') {
          assert.deepEqual(params, {});
          const { periodStart, asOf } = edition.payload.snapshot;
          return send({ environmentName: env.name, periodStart, periodEnd: asOf, updatedAt: asOf,
            totalMatches: 200, wins: [], encounters: [
              { name: b.name, rate: 23.5 }, { name: oldA.name, rate: 20 }, { name: '廃止済み', rate: 15 },
              { name: c.name, rate: 10 }, { name: d.name, rate: 8 }
            ] });
        }
        if (name === 'get_environment_dashboard_aggregates_v4') return send(dashboard(params));
        if (['get_my_build_stats','get_environment_reports','get_editorial_articles'].includes(name)) return send([]);
        if (name === 'get_analysis_aggregates_v3_exclusive') {
          assert.equal(params.p_include_all_users, false);
          assert.equal(params.p_include_reversed, false);
          assert.deepEqual(params.p_recent_deck_ids, []);
          assert.ok(Date.parse(params.p_played_to) > Date.parse(rows[0].played_at));
          assert.ok(Date.parse(params.p_played_to) <= Date.now());
          assert.equal(params.p_played_from, edition.payload.snapshot.periodStart);
          state.personalAsOf = params.p_played_to;
          return send(analysisFixture(rows.filter(r => r.played_at < params.p_played_to), params));
        }
        if (['get_analysis_aggregates_v1','get_analysis_aggregates_v3'].includes(name)) {
          assert.ok(!params.p_include_all_users || state.admin);
          const games = params.p_include_all_users ? reportRows : rows;
          return send(analysisFixture(params.p_rank_filters && !params.p_rank_filters.includes('unranked') ? [] : games, params));
        }
      }
      assert.ok(['HEAD','GET'].includes(req.method), 'unexpected mutation or RPC');
      if (url.pathname === '/auth/v1/user') return send(user);
      if (name === 'admin_users') return send(state.admin ? [{id: id(91)}] : []);
      if (name === 'deck_suggestions' && state.admin) return send([]);
      if (name === 'environments') return send([env]);
      if (name === 'decks' || name === 'deck_archetypes') return send(url.searchParams.get('is_active') === 'eq.false' ? [] : name === 'deck_archetypes' ? [...others, ...decks] : decks);
      // Only the home header preloads match entry. Deck management reads the same tables on demand.
      if (name === 'member_deck_settings' || name === 'deck_builds') {
        assert.equal(url.searchParams.get('user_id'), 'eq.' + user.id);
        if (name === 'member_deck_settings') return send([{ archetype_id: a.id, favorite: true, active_build_id: id(99) }]);
        return send([{ id: id(99), archetype_id: a.id, name: '標準型', archived: false, has_image: false, cards: [] }]);
      }
      if (name === 'matches' && url.searchParams.get('select') === 'id,rank_tier,master_group,grandmaster_rating') {
        assert.equal(url.searchParams.get('user_id'), 'eq.' + user.id);
        const ids = url.searchParams.get('id');
        assert.ok(ids.startsWith('in.('));
        return send(rows.filter(r => ids.includes(r.id)).map(({id}) => ({id,rank_tier:null,master_group:null,grandmaster_rating:null})));
      }
      if (name === 'matches' && url.searchParams.get('select') === 'result') {
        const query = url.searchParams;
        assert.equal(query.get('user_id'), 'eq.' + user.id);
        assert.equal(query.get('environment_id'), 'eq.' + env.id);
        assert.equal(query.get('order'), 'played_at.desc,id.desc');
        const start = Date.parse(edition.payload.snapshot.periodStart) + 86400000;
        assert.deepEqual(query.getAll('played_at'), ['gte.' + new Date(start).toISOString(), 'lt.' + new Date(start + 86400000).toISOString()]);
        const offset = Number(query.get('offset')), limit = Number(query.get('limit'));
        assert.ok(limit > 0 && limit <= 1000);
        return send(rows.filter(row => Date.parse(row.played_at) >= start)
          .slice(offset, offset + limit).map(({ result }) => ({ result })));
      }
      if (name === 'matches') {
        for (const key of ['id','environment_id','user_id']) assert.equal(url.searchParams.get(key), 'eq.' + rows[0][key]);
        return send([{ my_archetype_id: a.id, match_builds: { deck_builds: { name: '標準型' } } }]);
      }
      if (name === 'environment_review_member_releases' || name === 'environment_review_publications') {
        assert.equal(name, state.admin ? 'environment_review_publications' : 'environment_review_member_releases');
        if (!state.admin) assert.equal(url.searchParams.get('active'), 'eq.true');
        assert.equal(url.searchParams.get('environment_id'), 'eq.' + env.id);
        if (!state.published) return send([]);
        if (state.unavailable) return send({message: 'synthetic failure'}, 400);
        if (url.searchParams.get('select').includes('pairs:')) {
          const { environmentId, periodStart, asOf } = edition.payload.snapshot;
          return send([{ as_of: asOf, environmentId, periodStart, asOf, pairs: edition.payload.evaluation.pairs }]);
        }
        return send([edition]);
      }
      throw Error('unexpected read');
    } catch (error) {
      state.unexpected.push([req.method, name, error.message]);
      send({message: 'unexpected request'}, 400);
    }
  });
  return { api, state };
}
module.exports = { currentFixture, user, decks, others, env };
