begin;
set local lock_timeout = '3s';

-- Select the current environment independently of publication availability.
-- A newly opened environment without a release must never fall back to its predecessor.
create function private.current_public_environment_tiers()
returns jsonb language sql stable security definer set search_path = ''
as $$
  with current_env as (
    select e.id from public.environments e
    where public.is_match_input_window_open(e.allow_match_input, e.match_input_start_at,
                                            e.match_input_end_at, pg_catalog.statement_timestamp())
    order by e.created_at desc, e.start_date desc nulls last, e.id
    limit 1
  ), release as (
    select r.payload, r.published_at
    from current_env e join public.environment_review_member_releases r on r.environment_id = e.id
    where r.active and r.payload #>> '{snapshot,environmentId}' = e.id::text
  ), ranked as (
    select d.item->>'deckId' as id, d.item->>'name' as name, d.item->>'className' as class_name,
           (a.item->>'tier')::integer as tier,
           coalesce((d.item->>'encounterRate')::numeric, 0) as encounter, a.position
    from release r
    cross join lateral pg_catalog.jsonb_array_elements(r.payload #> '{snapshot,decks}') d(item)
    join lateral pg_catalog.jsonb_array_elements(r.payload #> '{evaluation,decks}') with ordinality a(item, position)
      on a.item->>'deckId' = d.item->>'deckId'
  )
  select pg_catalog.jsonb_build_object(
    'environmentName', r.payload #>> '{snapshot,environmentName}',
    'publishedAt', r.published_at, 'periodStart', r.payload #>> '{snapshot,periodStart}',
    'periodEnd', r.payload #>> '{snapshot,asOf}',
    'decks', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'tier', coalesce(d.tier, 5), 'name', d.name, 'className', d.class_name
      ) order by d.tier nulls last, d.encounter desc, d.position)
      from ranked d
      where (d.tier between 1 and 5 or d.tier is null)
        -- Mirror the member table's single known legacy duplicate, including its conditions.
        and not (d.id = '5fa97cd2-2607-4d66-bfb2-d8db0cd85914' and d.tier is null and exists (
          select 1 from ranked current_deck where current_deck.id = '45ac59ea-037c-4b2f-8334-9bdd3839f4c3'
            and current_deck.name = d.name and current_deck.class_name = d.class_name
        ))
    ), '[]'::jsonb)
  ) from release r
$$;

-- Bind the private helper at definition time; callers need no new schema/table grants.
create function public.get_current_public_environment_tiers()
returns jsonb language sql stable security invoker set search_path = ''
return private.current_public_environment_tiers();

alter function private.current_public_environment_tiers() owner to postgres;
alter function public.get_current_public_environment_tiers() owner to postgres;
revoke all on function private.current_public_environment_tiers(), public.get_current_public_environment_tiers()
  from public, anon, authenticated, service_role;
grant execute on function private.current_public_environment_tiers(), public.get_current_public_environment_tiers()
  to anon, authenticated;
commit;
