begin;
set local lock_timeout = '3s';

create function private.current_public_environment_matchups()
returns jsonb language sql stable security definer set search_path = ''
as $$
  with current_env as (
    select id from public.environments e
    where public.is_match_input_window_open(e.allow_match_input, e.match_input_start_at,
                                            e.match_input_end_at, statement_timestamp())
    order by e.created_at desc, e.start_date desc nulls last, e.id limit 1
  ), release as (
    select r.payload->'snapshot' as display, r.payload->'evaluation'->'pairs' as ratings,
           r.published_at, s.snapshot as frozen
    from current_env e join public.environment_review_member_releases r on r.environment_id = e.id
    join public.environment_review_runs s on (s.environment_id,s.id,s.as_of) = (r.environment_id,r.run_id,r.as_of)
    where r.active and r.payload #>> '{snapshot,environmentId}' = e.id::text
      and s.snapshot->>'snapshotId' = r.run_id::text and s.snapshot->>'environmentId' = e.id::text
      and s.snapshot->>'asOf' = r.payload #>> '{snapshot,asOf}'
      and s.snapshot->>'periodStart' = r.payload #>> '{snapshot,periodStart}'
  ), major as (
    -- Same order as ReviewReport.byEncounter (canonical UUID breaks ties).
    select d->>'deckId' as id, d->>'name' as name, d->>'className' as class_name,
           row_number() over rank_order - 1 as position
    from release cross join lateral jsonb_array_elements(display->'decks') d
    window rank_order as (order by (d->>'encounterRate')::double precision desc nulls last,
                                   (d->>'deckId') collate "C")
    order by position limit 8
  ), eligible as (
    -- Reject missing or ambiguous evidence. Never reconstruct contributors from live matches.
    select a.position as a, b.position as b, min(v->>'rating')::numeric::int as rating
    from release
    cross join lateral jsonb_array_elements(ratings) v
    join major a on a.id = v->>'a'
    join major b on b.id = v->>'b' and a.id < b.id
    join lateral jsonb_array_elements(display->'pairs') p on p->>'a' = a.id and p->>'b' = b.id
    join lateral jsonb_array_elements(frozen->'pairs') f on f->>'a' = a.id and f->>'b' = b.id
    group by a.position, b.position
    having count(*) = 1 and bool_and(
      v->'rating' in ('-2'::jsonb,'-1'::jsonb,'0'::jsonb,'1'::jsonb,'2'::jsonb)
      and f->'count' = p->'count' and jsonb_typeof(f->'count') = 'number'
      and f->>'count' ~ '^[0-9]+$' and f->'count' >= '10'::jsonb
      and jsonb_typeof(f->'contributors') = 'number' and f->>'contributors' ~ '^[0-9]+$'
      and f->'contributors' between '3'::jsonb and f->'count')
  )
  select jsonb_build_object('environmentName', display->>'environmentName',
    'periodStart', display->>'periodStart', 'periodEnd', display->>'asOf', 'publishedAt', published_at,
    'decks', coalesce((select jsonb_agg(jsonb_build_object('name',name,'className',class_name)
                        order by position) from major),'[]'::jsonb),
    'pairs', coalesce((select jsonb_agg(jsonb_build_object('a',a,'b',b,'rating',rating)
                        order by a,b) from eligible),'[]'::jsonb))
  from release
$$;

create function public.get_current_public_environment_matchups()
returns jsonb language sql stable security invoker set search_path = ''
return private.current_public_environment_matchups();

alter function private.current_public_environment_matchups() owner to postgres;
alter function public.get_current_public_environment_matchups() owner to postgres;
revoke all on function private.current_public_environment_matchups(), public.get_current_public_environment_matchups()
  from public, anon, authenticated, service_role;
grant execute on function private.current_public_environment_matchups(), public.get_current_public_environment_matchups()
  to anon, authenticated;
commit;
