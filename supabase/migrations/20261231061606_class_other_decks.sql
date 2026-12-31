-- Class-specific fallback slots already exist in the live catalog. Preserve
-- their IDs, ordering, and every match. Empty installations provision their own
-- catalog separately. Refuse to activate a partial or ambiguous legacy set.
set local lock_timeout = '3s';
do $activate$
declare
  classes constant text[] := array['エルフ','ロイヤル','ウィッチ','ドラゴン','ナイトメア','ビショップ','ネメシス'];
  present integer;
  valid integer;
begin
  select count(*), count(distinct class_name) filter (where is_other and environment_id is null and name = 'その他' || class_name)
    into present, valid
  from public.deck_archetypes
  where name in (select 'その他' || c from unnest(classes) c);
  if present <> 0 and (present <> 7 or valid <> 7) then
    raise exception 'Unexpected class fallback catalog';
  end if;
  update public.deck_archetypes set is_active = true
  where is_other and not is_active and environment_id is null
    and class_name = any(classes) and name = 'その他' || class_name;
end;
$activate$;

-- Keep normal catalog edits/approvals from repurposing a reserved ID,
-- including edits submitted from a stale management page.
create function private.guard_class_other_deck()
returns trigger language plpgsql security invoker set search_path = ''
as $guard$
declare
  names constant text[] := array['その他エルフ','その他ロイヤル','その他ウィッチ','その他ドラゴン',
    'その他ナイトメア','その他ビショップ','その他ネメシス'];
begin
  if tg_op <> 'INSERT' and old.is_other and old.name = any(names) then
    if tg_op = 'DELETE' or (old.id,old.name,old.class_name,old.is_other,old.environment_id,old.environment_name,old.is_active)
      is distinct from (new.id,new.name,new.class_name,new.is_other,new.environment_id,new.environment_name,new.is_active) then
      raise exception 'Reserved class fallback slot' using errcode = '23514';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  -- The legacy environment_name is display metadata. It must not let a
  -- second slot with the same name pass the per-environment unique index.
  if new.name = any(names) and (not new.is_other or new.environment_id is not null
      or new.name <> 'その他' || new.class_name
      or exists (select from public.deck_archetypes where name = new.name and id <> new.id)) then
    raise exception 'Invalid class fallback slot' using errcode = '23514';
  end if;
  return new;
end;
$guard$;

revoke all on function private.guard_class_other_deck() from public, anon, authenticated, service_role;
create trigger protect_class_other_deck
  before insert or update or delete on public.deck_archetypes
  for each row execute function private.guard_class_other_deck();

-- Keep every registration in the total and both perspectives in the
-- win counts. Exclude other decks only when choosing ranking candidates,
-- before TOP limits, contributor checks, movement and historical ranks.
-- Replaces the private implementations from 20261201070537 and
-- 20261221075740. Public entry points, grants and cache TTLs are unchanged.
create or replace function private.current_public_encounters(p_expected_environment_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  as_of constant timestamptz := statement_timestamp();
  env record;
  starts timestamptz;
  ends timestamptz;
  result jsonb;
begin
  -- The caller's ID is a consistency check, never a history/filter selector.
  select e.id, e.name, e.dashboard_end_at,
         case when e.match_input_start_at >= opening.base
                   and e.match_input_start_at < opening.base + interval '24 hours'
              then e.match_input_start_at else opening.base end as environment_start
    into env
    from public.environments e
    cross join lateral (select coalesce(e.start_date::timestamp at time zone 'Asia/Tokyo', e.created_at) as base) opening
    where public.is_match_input_window_open(e.allow_match_input, e.match_input_start_at, e.match_input_end_at, as_of)
    order by e.created_at desc, e.start_date desc nulls last, e.id limit 1;
  if not found or env.id is distinct from p_expected_environment_id then return null; end if;

  if env.dashboard_end_at <= as_of then
    ends := env.dashboard_end_at; -- v4 default is the entire environment
  else
    ends := date_bin(interval '30 minutes', as_of, timestamptz '1970-01-01 00:00Z');
    starts := ends - interval '168 hours';
  end if;

  -- Cache identity includes the effective lower bound. A legacy entry with a
  -- different population cannot hit, even while its five-minute TTL is live.
  starts := least(ends, greatest(starts, env.environment_start));

  select c.snapshot into result from private.public_encounter_cache c
   where c.environment_id = env.id and c.period_start is not distinct from starts and c.period_end = ends
     and c.refreshed_at > as_of - interval '5 minutes';
  if not found then
    -- Concurrent misses elect a single refresher. The claim and the computed
    -- value commit together; errors leave no partially refreshed snapshot.
    insert into private.public_encounter_cache as c(environment_id, period_start, period_end, refreshed_at)
      values (env.id, starts, ends, as_of)
    on conflict (environment_id) do update
      set period_start = excluded.period_start, period_end = excluded.period_end, refreshed_at = excluded.refreshed_at
      where c.period_start is distinct from excluded.period_start or c.period_end <> excluded.period_end
         or c.refreshed_at <= excluded.refreshed_at - interval '5 minutes';
    if found then
      -- v4 all-ranks population: matches_rank_metadata_check enforces the 17
      -- supported atoms (including unranked). An encounter always qualifies
      -- as a target registration, including a mirror. Count each match once.
      with counts as materialized (
        select m.opponent_archetype_id as id, count(*) as n
        from public.matches m
        where m.environment_id = env.id and m.played_at < ends
          and m.played_at >= starts
        group by m.opponent_archetype_id
      ), top_three as (
        select a.name, c.id, c.n from counts c join public.deck_archetypes a on a.id = c.id
        where not a.is_other
        order by c.n desc, c.id limit 3
      ), population as (
        select sum(n)::bigint as total from counts -- includes unclassified opponents
      )
      select case when count(*) > 0 then jsonb_build_object(
        'periodStart', starts, 'periodEnd', ends, 'updatedAt', as_of,
        'totalMatches', max(p.total), 'decks', jsonb_agg(jsonb_build_object(
          'name', t.name, 'encounterRate', t.n::double precision / p.total * 100
        ) order by t.n desc, t.id)
      ) end into result from top_three t cross join population p;
      update private.public_encounter_cache set snapshot = result where environment_id = env.id;
    else
      select c.snapshot into result from private.public_encounter_cache c
        where c.environment_id = env.id and c.period_start is not distinct from starts and c.period_end = ends;
    end if;
  end if;
  return result || jsonb_build_object('environmentName', env.name);
end;
$$;

create or replace function private.current_public_meta()
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  as_of constant timestamptz := statement_timestamp();
  env record;
  starts timestamptz;
  ends timestamptz;
  -- NULL means the finished-environment (all-time) view. Two identical
  -- current periods can have different prior windows after an opening edit.
  window_floor timestamptz;
  result jsonb;
begin
  select e.id, e.name, e.dashboard_end_at,
    case when e.match_input_start_at >= opening.base and e.match_input_start_at < opening.base + interval '24 hours'
         then e.match_input_start_at else opening.base end as environment_start
  into env from public.environments e
  cross join lateral (select coalesce(e.start_date::timestamp at time zone 'Asia/Tokyo', e.created_at) as base) opening
  where public.is_match_input_window_open(e.allow_match_input, e.match_input_start_at, e.match_input_end_at, as_of)
  order by e.created_at desc, e.start_date desc nulls last, e.id limit 1;
  if not found then return null; end if;
  if env.dashboard_end_at <= as_of then
    ends := env.dashboard_end_at;
    starts := env.environment_start;
  else
    ends := date_bin(interval '30 minutes', as_of, timestamptz '1970-01-01 00:00Z');
    starts := greatest(ends - interval '168 hours', env.environment_start);
    window_floor := greatest(ends - interval '336 hours', env.environment_start);
  end if;
  starts := least(starts, ends);

  select c.snapshot into result from private.public_meta_cache c
    where c.environment_id = env.id and c.period_start = starts and c.period_end = ends
      and c.history_start is not distinct from window_floor
      and c.refreshed_at > as_of - interval '5 minutes';
  if not found then
    insert into private.public_meta_cache as c(environment_id, period_start, period_end, refreshed_at, history_start)
    values (env.id, starts, ends, as_of, window_floor)
    on conflict (environment_id) do update set period_start = excluded.period_start,
      period_end = excluded.period_end, refreshed_at = excluded.refreshed_at, history_start = excluded.history_start
    where c.period_start <> excluded.period_start or c.period_end <> excluded.period_end
      or c.history_start is distinct from excluded.history_start
      or c.refreshed_at <= excluded.refreshed_at - interval '5 minutes';
    if found then
      -- Only a cache miss reads match rows. Share the bounded scan across
      -- the existing TOP5 and the seven historical cutoffs.
      with recent as materialized (
        select m.my_archetype_id as pilot, m.opponent_archetype_id as opponent, m.result, m.user_id, m.played_at
        from public.matches m where m.environment_id = env.id
          and m.played_at >= coalesce(window_floor, starts) and m.played_at < ends
      ), source as materialized (
        select * from recent where played_at >= starts
      ), population as (
        select count(*) as total, count(distinct user_id) as contributors from source
      ), evaluated as (
        select side.deck, count(*) filter (where side.opposing) as encounters,
          count(distinct s.user_id) filter (where side.opposing) as encounter_users,
          count(*) filter (where not side.opposing or s.pilot is distinct from s.opponent) as registrations,
          count(distinct s.user_id) as win_users,
          (count(*) filter (where side.won))::double precision / count(*) * 100 as win_rate
        from source s cross join lateral (values
          (s.pilot, false, s.result = 'win'), (s.opponent, true, s.result = 'lose')
        ) side(deck, opposing, won)
        where side.deck is not null group by side.deck
      ), decks as materialized (
        select a.name, e.* from evaluated e join public.deck_archetypes a on a.id = e.deck
        where not a.is_other
      ), encounter_top as (
        select *, bool_and(encounter_users >= 3) over (order by encounters desc, deck) as publish
        from decks where encounters > 0 order by encounters desc, deck limit 5
      ), win_top as (
        select *, bool_and(win_users >= 3) over (order by win_rate desc, registrations desc, deck) as publish
        from decks where registrations >= 10 order by win_rate desc, registrations desc, deck limit 5
      ), days as (
        -- day 0 is the current TOP5. Days 6..1 complete the chart.
        -- Day 7 is the non-overlapping comparison week only.
        select n, ends - n * interval '24 hours' as cutoff
        from generate_series(1, 7) as d(n) where window_floor is not null
      ), daily_counts as (
        -- The denominator includes unclassified opponents, just like TOP5.
        select d.n, r.opponent as deck, count(*) as hits,
          count(distinct r.user_id) as contributors,
          sum(count(*)) over (partition by d.n) as total
        from days d join recent r
          on r.played_at >= d.cutoff - interval '168 hours' and r.played_at < d.cutoff
        group by d.n, r.opponent
      ), daily_ranks as (
        -- Rank the whole catalog before selecting today's decks. Never
        -- disclose a lower rank after an ineligible one, even historically.
        select c.*, row_number() over w as pos, bool_and(c.contributors >= 3) over w as publish
        from daily_counts c join public.deck_archetypes a on a.id = c.deck
        where c.n < 7 and not a.is_other
        window w as (partition by c.n order by c.hits desc, c.deck)
      ), chart as (
        select e.deck, e.encounters, jsonb_agg(
          case when r.publish and r.pos <= 5 then round(r.hits * 100::numeric / r.total, 1) end
          order by d.n desc
        ) || jsonb_build_array(round(e.encounters * 100::numeric / p.total, 1)) as points
        from encounter_top e cross join population p cross join days d
        left join daily_ranks r on r.n = d.n and r.deck = e.deck
        where e.publish and d.n <= 6
        group by e.deck, e.encounters, p.total
      ), comparable as (
        select p.total::numeric as current_total, prev.total as prior_total
        from population p cross join (select max(total) as total from daily_counts where n = 7) prev
        where window_floor = ends - interval '336 hours' and p.total >= 30 and prev.total >= 30
      ), movement as (
        -- Exact cross-products give the same +/-0.5 point threshold and
        -- ordering as the member dashboard, before any display rounding.
        select e.deck, e.name, e.encounter_users >= 3 and prev.contributors >= 3 as safe,
          -- Each observation uses its own denominator, including unclassified opponents.
          round(prev.hits * 100::numeric / c.prior_total, 1) as previous_rate,
          round(e.encounters * 100::numeric / c.current_total, 1) as current_rate,
          e.encounters * c.prior_total - prev.hits * c.current_total as diff,
          c.prior_total * c.current_total as denominator
        from decks e join daily_counts prev on prev.n = 7 and prev.deck = e.deck
        cross join comparable c where e.encounters > 0
      ), ordered as (
        select m.*, row_number() over w as pos, bool_and(safe) over w as publish
        from movement m where abs(diff) * 200 >= denominator
        window w as (partition by (diff > 0) order by abs(diff) desc, deck)
      ), changes as (
        select diff > 0 as increasing, jsonb_agg(jsonb_build_object(
          'name', name, 'previousRate', previous_rate, 'currentRate', current_rate
        ) order by pos) as items
        from ordered where publish and pos <= 3 group by (diff > 0)
      )
      -- Stop at the first suppressed row. Never promote a lower-ranked deck.
      select case when p.contributors >= 3 then jsonb_build_object(
        'periodStart', starts, 'periodEnd', ends, 'updatedAt', as_of, 'totalMatches', p.total,
        'encounters', coalesce((select jsonb_agg(jsonb_build_object('name', name,
          'rate', encounters::double precision / p.total * 100) order by encounters desc, deck)
          from encounter_top where publish), '[]'::jsonb),
        'wins', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'rate', win_rate)
          order by win_rate desc, registrations desc, deck) from win_top where publish), '[]'::jsonb)
      ) || case when window_floor is null then '{}'::jsonb else jsonb_build_object(
        'trends', jsonb_build_object(
          'history', coalesce((select jsonb_agg(points order by encounters desc, deck) from chart), '[]'::jsonb),
          'comparison', (select jsonb_build_object(
            'previousStart', window_floor,
            'increases', coalesce((select items from changes where increasing), '[]'::jsonb),
            'decreases', coalesce((select items from changes where not increasing), '[]'::jsonb)
          ) from comparable)
        )
      ) end else '{}'::jsonb end into result from population p;
      update private.public_meta_cache set snapshot = result where environment_id = env.id;
    else
      select c.snapshot into result from private.public_meta_cache c
        where c.environment_id = env.id and c.period_start = starts and c.period_end = ends
          and c.history_start is not distinct from window_floor;
    end if;
  end if;
  return result || jsonb_build_object('environmentName', env.name);
end;
$$;

-- Read-only, site-wide usage. The caller's grants and matches RLS still apply.
-- No identifiers or individual matches are returned or persisted.
create or replace function public.get_admin_usage_summary(p_days integer default 28)
returns jsonb
language plpgsql stable security invoker
set search_path = ''
as $$
declare
  v_as_of constant timestamptz := statement_timestamp();
  v_today constant date := (v_as_of at time zone 'Asia/Tokyo')::date;
  v_result jsonb;
begin
  if auth.uid() is null or auth.jwt() -> 'is_anonymous' is distinct from 'false'::jsonb
     or public.is_admin() is not true then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_days is null or p_days not in (7, 28, 90) then
    raise exception 'Invalid period' using errcode = '22023';
  end if;

  -- One row per member per registration day. Earlier history only needs
  -- one marker per member to distinguish a return from a first registration.
  with member_days as (
    select user_id,
      greatest((created_at at time zone 'Asia/Tokyo')::date, v_today - 3 * p_days - 1) as d,
      count(*) as entries
    from public.matches
    where created_at <= v_as_of
    group by 1, 2
  ), activity as (
    select d, entries, user_id, lag(d) over (partition by user_id order by d) as prior_day
    from member_days
  ), periods(label, start_day) as (
    values ('current', v_today - p_days), ('previous', v_today - 2 * p_days)
  ), people as (
    select p.label, a.user_id, count(*) as active_days, sum(a.entries) as entries,
      bool_or(a.prior_day is null) as is_first,
      bool_or(a.prior_day >= p.start_day - p_days and a.prior_day < p.start_day) as continued
    from periods p join activity a on a.d >= p.start_day and a.d < p.start_day + p_days
    group by p.label, a.user_id
  ), summaries as (
    select p.label, jsonb_build_object(
      'users', count(u.user_id), 'matches', coalesce(sum(u.entries), 0),
      'first', count(*) filter (where u.is_first),
      'continuing', count(*) filter (where u.continued),
      'returning', count(*) filter (where not u.is_first and not u.continued),
      'multiDay', count(*) filter (where u.active_days >= 2),
      'fourDays', count(*) filter (where u.active_days >= 4)
    ) as summary
    from periods p left join people u using (label)
    group by p.label
  ), daily as (
    select v_today - n as d, count(a.user_id) as users, coalesce(sum(a.entries), 0) as matches,
      count(a.user_id) filter (where a.prior_day is null) as first_count
    from generate_series(0, p_days) n left join activity a on a.d = v_today - n
    group by n
  ), sides as (
    -- The two choices in each registration are independent, even in mirrors.
    -- Retain inactive archetypes. A side without an archetype is included only
    -- in the overall denominator; do not read private deck names to guess it.
    select a.class_name, side.own, a.is_other and a.name = ('その他' || a.class_name) as other
    from public.matches m
    cross join lateral (values (true, m.my_archetype_id), (false, m.opponent_archetype_id)) side(own, deck)
    join public.deck_archetypes a on a.id = side.deck
    where m.created_at >= (v_today - p_days)::timestamp at time zone 'Asia/Tokyo'
      and m.created_at < v_today::timestamp at time zone 'Asia/Tokyo'
  ), class_usage as (
    select c.name, c.ord,
      count(*) filter (where s.own and s.other) as my_other,
      count(*) filter (where s.own) as my_total,
      count(*) filter (where not s.own and s.other) as opponent_other,
      count(*) filter (where not s.own) as opponent_total
    from unnest(array['エルフ','ロイヤル','ウィッチ','ドラゴン','ナイトメア','ビショップ','ネメシス'])
      with ordinality c(name, ord)
    left join sides s on s.class_name = c.name
    group by c.name, c.ord
  )
  select jsonb_build_object(
    'days', p_days, 'asOf', v_as_of,
    'today', (select jsonb_build_object('users', users, 'matches', matches) from daily where d = v_today),
    'current', (select summary from summaries where label = 'current'),
    'previous', (select summary from summaries where label = 'previous'),
    'otherDecks', (select jsonb_agg(jsonb_build_object(
      'className', c.name, 'my', c.my_other, 'myTotal', c.my_total,
      'opponent', c.opponent_other, 'opponentTotal', c.opponent_total
    ) order by c.ord) from class_usage c),
    'daily', (select jsonb_agg(jsonb_build_object(
      'date', d, 'users', users, 'matches', matches, 'first', first_count
    ) order by d) from daily where d < v_today)
  ) into v_result;
  return v_result;
end;
$$;
