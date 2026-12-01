-- Replace only the two existing function bodies; signatures, grants and cache TTL are preserved.
begin;

CREATE OR REPLACE FUNCTION private.get_environment_dashboard_aggregates_v4(p_environment_id uuid, p_period text, p_rank_filters text[] DEFAULT array['unranked', 'beginner', 'd', 'c', 'b', 'a', 'aa', 'master:emerald', 'master:topaz', 'master:ruby', 'master:sapphire', 'master:diamond', 'grandmaster:none', 'grandmaster:epic', 'grandmaster:ultimate', 'grandmaster:legend', 'grandmaster:beyond']::text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  aggregated_at timestamptz := pg_catalog.statement_timestamp();
  data_through timestamptz;
  duration interval;
  configured_end timestamptz;
  environment_start timestamptz;
  end_source text := 'now';
begin
  -- A boolean JSON claim is required: missing, null, string and anonymous claims fail closed.
  -- No reliance on current_user (the definer owner) or editable user_metadata.
  if auth.uid() is null
    or (auth.jwt() -> 'is_anonymous') is distinct from 'false'::jsonb then
    raise exception 'Member authentication required' using errcode = '42501';
  end if;
  if p_period is null or p_period not in ('24h', '3d', '7d', '30d', 'all') then
    raise exception 'Invalid environment dashboard period' using errcode = '22023';
  end if;
  -- Validate before filtering. Empty, null, non-atomic and oversized inputs fail closed.
  if p_rank_filters is null or pg_catalog.array_ndims(p_rank_filters) is distinct from 1
    or pg_catalog.cardinality(p_rank_filters) not between 1 and 17
    or exists (select 1 from pg_catalog.unnest(p_rank_filters) v where v is null or not (v = any(array['unranked', 'beginner', 'd', 'c', 'b', 'a', 'aa', 'master:emerald', 'master:topaz', 'master:ruby', 'master:sapphire', 'master:diamond', 'grandmaster:none', 'grandmaster:epic', 'grandmaster:ultimate', 'grandmaster:legend', 'grandmaster:beyond']::text[]))) then
    raise exception 'Invalid atomic rank selection' using errcode = '22023';
  end if;
  -- Canonical order and deduplication do not multiply source matches.
  select pg_catalog.array_agg(v order by ord) into p_rank_filters
  from pg_catalog.unnest(array['unranked', 'beginner', 'd', 'c', 'b', 'a', 'aa', 'master:emerald', 'master:topaz', 'master:ruby', 'master:sapphire', 'master:diamond', 'grandmaster:none', 'grandmaster:epic', 'grandmaster:ultimate', 'grandmaster:legend', 'grandmaster:beyond']::text[]) with ordinality as allowed(v, ord)
  where v = any(p_rank_filters);
  select e.dashboard_end_at, case when e.match_input_start_at >= opening.base
                   and e.match_input_start_at < opening.base + interval '24 hours'
              then e.match_input_start_at else opening.base end
    into configured_end, environment_start
    from public.environments e
    cross join lateral (select coalesce(e.start_date::timestamp at time zone 'Asia/Tokyo', e.created_at) as base) opening
    where e.id = p_environment_id;
  if not found then
    raise exception 'Invalid environment dashboard environment' using errcode = '22023';
  end if;

  data_through := pg_catalog.date_bin(interval '30 minutes', aggregated_at, timestamptz '1970-01-01 00:00:00+00');
  if configured_end is not null and configured_end <= aggregated_at then
    data_through := configured_end;
    end_source := 'configured';
  end if;
  -- Hours, not calendar days: elapsed windows remain identical across session time zones/DST.
  duration := case p_period when '24h' then interval '24 hours'
    when '3d' then interval '72 hours' when '7d' then interval '168 hours'
    when '30d' then interval '720 hours' end;

  return (
    with requested(label, starts, ends) as (
      select 'current'::text, data_through - duration, data_through
      union all
      select 'previous'::text, data_through - duration * 2, data_through - duration where p_period <> 'all'
    ), periods as (
      -- An empty intersection is [ends, ends), never an unbounded query.
      select label, least(ends, greatest(starts, environment_start)) as starts, ends
      from requested
    ), catalog as materialized (
      -- All common classifications, including inactive ones, independent of observed matches.
      select a.id::text as key, a.name, a.class_name from public.deck_archetypes a
      union all select 'unclassified', '未分類', null::text
    ), source as materialized (
      select p.label,
        coalesce(m.my_archetype_id::text, 'unclassified') as my_key,
        coalesce(m.opponent_archetype_id::text, 'unclassified') as opponent_key, m.result
      from periods p join public.matches m
        on m.played_at >= p.starts and m.played_at < p.ends
      where m.environment_id = p_environment_id
        and (case when m.rank_tier is null then 'unranked'
          when m.rank_tier = 'master' then 'master:' || m.master_group
          when m.rank_tier = 'grandmaster' then 'grandmaster:' || m.grandmaster_rating
          else m.rank_tier end) = any(p_rank_filters)
    ), totals as (
      select p.label, p.starts, p.ends, pg_catalog.count(s.label) as total,
        case when pg_catalog.count(s.label) = 0 then 'no_data'
          else 'available' end as status
      from periods p left join source s on s.label = p.label
      group by p.label, p.starts, p.ends
    ), encounters as (
      select label, opponent_key as key, pg_catalog.count(*) as total
      from source group by label, opponent_key
    ), evaluations as (
      select s.label, v.key,
        pg_catalog.count(*) filter (where v.side = 0 or s.my_key <> s.opponent_key) as registrations,
        pg_catalog.count(*) as total,
        pg_catalog.count(*) filter (where v.won) as wins
      from source s cross join lateral (
        values (s.my_key, 0, s.result = 'win'), (s.opponent_key, 1, s.result = 'lose')
      ) v(key, side, won)
      group by s.label, v.key
    ), states as (
      select c.key, t.label, e.total as encounter_count, w.registrations, w.total as evaluations, w.wins,
        case when t.status <> 'available' then t.status
          when e.total is null then 'no_data'
          else 'available' end as encounter_status,
        case when t.status <> 'available' then t.status
          when w.total is null then 'no_data'
          else 'available' end as winrate_status
      from catalog c cross join totals t
      left join encounters e on e.label = t.label and e.key = c.key
      left join evaluations w on w.label = t.label and w.key = c.key
    ), safe_deck_periods as (
      select key, label, pg_catalog.jsonb_build_object(
        'encounter', pg_catalog.jsonb_build_object('status', encounter_status,
          'count', case when encounter_status = 'available' then encounter_count else null end),
        'winrate', pg_catalog.jsonb_build_object('status', winrate_status,
          'targetRegistrations', case when winrate_status = 'available' then registrations else null end,
          'evaluationCount', case when winrate_status = 'available' then evaluations else null end,
          'wins', case when winrate_status = 'available' then wins else null end)
      ) as payload from states
    ), safe_totals as (
      select label, pg_catalog.jsonb_build_object('start', starts, 'end', ends,
        'total', pg_catalog.jsonb_build_object('status', status,
          'totalMatches', case when status = 'available' then total else null end)) as payload
      from totals
    )
    select pg_catalog.jsonb_build_object(
      'version', 4, 'environmentStart', environment_start, 'endSource', end_source,
      'comparison', case when p_period = 'all' then 'not_applicable'
        when environment_start > data_through - duration * 2 then 'partial_period' else 'previous_period' end, 'period', p_period, 'rankFilters', p_rank_filters, 'environmentId', p_environment_id,
      'aggregatedAt', aggregated_at, 'dataThrough', data_through,
      'current', (select payload from safe_totals where label = 'current'),
      'previous', (select payload from safe_totals where label = 'previous'),
      'decks', (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'key', c.key, 'name', c.name, 'className', c.class_name,
        'current', cur.payload, 'previous', prev.payload
      ) order by c.key) from catalog c
        join safe_deck_periods cur on cur.key = c.key and cur.label = 'current'
        left join safe_deck_periods prev on prev.key = c.key and prev.label = 'previous')
    )
  );
end;
$function$;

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

commit;
