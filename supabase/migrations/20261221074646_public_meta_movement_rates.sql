begin;
set local lock_timeout = '3s';
-- Swap the payload and invalidate the derived five-minute cache atomically.
-- The existing public wrapper, privileges and source data stay unchanged.
lock table private.public_meta_cache in access exclusive mode;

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
        where c.n < 7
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

delete from private.public_meta_cache;
commit;
