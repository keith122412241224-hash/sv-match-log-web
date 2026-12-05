begin;
set local lock_timeout = '3s';

-- Separate on-demand cache so landing visits never pay for win-rate aggregation.
create table private.public_meta_cache (
  environment_id uuid primary key references public.environments(id) on delete cascade,
  period_start timestamptz not null,
  period_end timestamptz not null,
  refreshed_at timestamptz not null,
  snapshot jsonb
);
alter table private.public_meta_cache enable row level security;
revoke all on private.public_meta_cache from public, anon, authenticated, service_role;

create function private.current_public_meta()
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  as_of constant timestamptz := statement_timestamp();
  env record;
  starts timestamptz;
  ends timestamptz;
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
  end if;
  starts := least(starts, ends);

  select c.snapshot into result from private.public_meta_cache c
    where c.environment_id = env.id and c.period_start = starts and c.period_end = ends
      and c.refreshed_at > as_of - interval '5 minutes';
  if not found then
    insert into private.public_meta_cache as c(environment_id, period_start, period_end, refreshed_at)
    values (env.id, starts, ends, as_of)
    on conflict (environment_id) do update set period_start = excluded.period_start,
      period_end = excluded.period_end, refreshed_at = excluded.refreshed_at
    where c.period_start <> excluded.period_start or c.period_end <> excluded.period_end
      or c.refreshed_at <= excluded.refreshed_at - interval '5 minutes';
    if found then
      with source as materialized (
        select m.my_archetype_id as pilot, m.opponent_archetype_id as opponent, m.result, m.user_id
        from public.matches m where m.environment_id = env.id and m.played_at >= starts and m.played_at < ends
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
      )
      -- Stop at the first suppressed row. Never promote a lower-ranked deck.
      select case when p.contributors >= 3 then jsonb_build_object(
        'periodStart', starts, 'periodEnd', ends, 'updatedAt', as_of, 'totalMatches', p.total,
        'encounters', coalesce((select jsonb_agg(jsonb_build_object('name', name,
          'rate', encounters::double precision / p.total * 100) order by encounters desc, deck)
          from encounter_top where publish), '[]'::jsonb),
        'wins', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'rate', win_rate)
          order by win_rate desc, registrations desc, deck) from win_top where publish), '[]'::jsonb)
      ) else '{}'::jsonb end into result from population p;
      update private.public_meta_cache set snapshot = result where environment_id = env.id;
    else
      select c.snapshot into result from private.public_meta_cache c
        where c.environment_id = env.id and c.period_start = starts and c.period_end = ends;
    end if;
  end if;
  return result || jsonb_build_object('environmentName', env.name);
end;
$$;

create function public.get_current_public_meta()
returns jsonb language sql volatile security invoker set search_path = ''
return private.current_public_meta();

alter function private.current_public_meta() owner to postgres;
alter function public.get_current_public_meta() owner to postgres;
revoke all on function private.current_public_meta(), public.get_current_public_meta() from public, anon, authenticated, service_role;
grant execute on function private.current_public_meta(), public.get_current_public_meta() to anon, authenticated;
commit;
