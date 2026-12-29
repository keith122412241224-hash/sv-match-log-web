-- Additive. No backfill, nullable inference or changes to shared analysis.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create table public.deck_builds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  archetype_id uuid not null references public.deck_archetypes(id),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40 and name !~ '[[:cntrl:]]'),
  cards jsonb not null default '[]' check (jsonb_typeof(cards) = 'array' and jsonb_array_length(cards) <= 40 and octet_length(cards::text) <= 4096),
  -- Small optimized WebP. Never select the image in a list or an analysis query.
  recipe_image text check (octet_length(recipe_image) between 16 and 327680 and left(recipe_image,4) = 'UklG'),
  has_image boolean generated always as (recipe_image is not null) stored,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, archetype_id, id),
  unique (user_id, archetype_id, name)
);

create table public.member_deck_settings (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  archetype_id uuid not null references public.deck_archetypes(id),
  favorite boolean not null default false,
  active_build_id uuid,
  primary key (user_id, archetype_id),
  foreign key (user_id, archetype_id, active_build_id) references public.deck_builds(user_id, archetype_id, id)
);

-- Even users with administrative read access to matches cannot see these links.
create table public.match_builds (
  match_id uuid primary key references public.matches(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  archetype_id uuid not null,
  build_id uuid not null,
  foreign key (user_id, archetype_id, build_id) references public.deck_builds(user_id, archetype_id, id)
);
create index match_builds_owner_idx on public.match_builds(user_id, archetype_id, build_id);

alter table public.deck_builds enable row level security;
alter table public.member_deck_settings enable row level security;
alter table public.match_builds enable row level security;
revoke all on public.deck_builds, public.member_deck_settings, public.match_builds from public, anon, authenticated, service_role;
grant select, insert (archetype_id, name, cards, recipe_image), update (name, cards, recipe_image, archived)
  on public.deck_builds to authenticated;
grant select, insert (archetype_id, favorite, active_build_id), update (favorite, active_build_id)
  on public.member_deck_settings to authenticated;
grant select, delete, insert (match_id, archetype_id, build_id)
  on public.match_builds to authenticated;

create policy member_builds on public.deck_builds for all to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt()->'is_anonymous') = 'false'::jsonb)
  with check (user_id = (select auth.uid()) and (select auth.jwt()->'is_anonymous') = 'false'::jsonb);
create policy member_settings on public.member_deck_settings for all to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt()->'is_anonymous') = 'false'::jsonb)
  with check (user_id = (select auth.uid()) and (select auth.jwt()->'is_anonymous') = 'false'::jsonb);
create policy member_match_builds on public.match_builds for all to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt()->'is_anonymous') = 'false'::jsonb)
  with check (user_id = (select auth.uid()) and (select auth.jwt()->'is_anonymous') = 'false'::jsonb
    and exists (select from public.matches m where m.id = match_id and m.user_id = (select auth.uid())
      and m.my_archetype_id = match_builds.archetype_id));

-- Serialize quota checks per owner. Only a new build becomes active automatically.
create function public.check_member_build() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.user_id is distinct from auth.uid() or auth.jwt()->'is_anonymous' is distinct from 'false'::jsonb then
    raise exception 'Members only' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and not exists (select from public.deck_archetypes where id = new.archetype_id and is_active) then
    raise exception 'Invalid deck' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' or (new.recipe_image is not null and old.recipe_image is null) then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 714));
    if tg_op = 'INSERT' and (select count(*) from public.deck_builds where user_id = new.user_id) >= 200 then
      raise exception 'build_limit' using errcode = '23514';
    end if;
    if new.recipe_image is not null and (select count(*) from public.deck_builds where user_id = new.user_id and has_image) >= 10 then
      raise exception 'image_limit' using errcode = '23514';
    end if;
  end if;
  if exists (select from jsonb_array_elements(new.cards) c where jsonb_typeof(c) <> 'object'
    or jsonb_typeof(c->'id') is distinct from 'number' or (c->>'id') !~ '^[1-9][0-9]{0,12}$'
    or jsonb_typeof(c->'count') is distinct from 'number' or (c->>'count') !~ '^[1-3]$')
    or (select count(distinct c->>'id') from jsonb_array_elements(new.cards) c) <> jsonb_array_length(new.cards)
    or (select sum((c->>'count')::int) from jsonb_array_elements(new.cards) c) > 40 then
    raise exception 'Invalid recipe' using errcode = '23514';
  end if;
  return new;
end $$;

create function public.activate_member_build() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.member_deck_settings(archetype_id, active_build_id) values(new.archetype_id,new.id)
      on conflict (user_id, archetype_id) do update set active_build_id = excluded.active_build_id;
  elsif new.archived then
    update public.member_deck_settings set active_build_id = null
      where user_id = new.user_id and archetype_id = new.archetype_id and active_build_id = new.id;
  end if;
  return new;
end $$;

create trigger check_member_build before insert or update on public.deck_builds
  for each row execute function public.check_member_build();
create trigger activate_member_build after insert or update of archived on public.deck_builds
  for each row execute function public.activate_member_build();

-- Separate updates prevent changing a favorite from resetting the last used build.
create function public.set_member_deck(p_deck uuid, p_favorite boolean, p_build uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is null or auth.jwt()->'is_anonymous' is distinct from 'false'::jsonb then
    raise exception 'Members only' using errcode = '42501';
  end if;
  if p_favorite is not null then
    insert into public.member_deck_settings(archetype_id,favorite) values(p_deck,p_favorite)
      on conflict (user_id,archetype_id) do update set favorite = excluded.favorite;
  else
    if p_build is not null and not exists (select from public.deck_builds where id = p_build
        and user_id = auth.uid() and archetype_id = p_deck and not archived for share) then
      raise exception 'Unknown build' using errcode = '23514';
    end if;
    insert into public.member_deck_settings(archetype_id,active_build_id) values(p_deck,p_build)
      on conflict (user_id,archetype_id) do update set active_build_id = excluded.active_build_id;
  end if;
end $$;

-- Existing and older editors can change the archetype without learning the build ID.
create function public.clear_obsolete_build() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.match_builds where match_id = new.id and user_id = old.user_id;
  return new;
end $$;
create trigger clear_obsolete_build after update of my_archetype_id on public.matches
  for each row when (new.my_archetype_id is distinct from old.my_archetype_id)
  execute function public.clear_obsolete_build();

-- Retain normal request identity. A retry that lost the race writes nothing,
-- leaving the caller to compare the previously committed match and link.
create function public.save_member_match(p_match jsonb, p_id uuid, p_request_id uuid, p_build_id uuid)
returns table(id uuid, created_at timestamptz) language plpgsql security invoker set search_path = '' as $$
declare
  owner_id constant uuid := auth.uid();
  archetype constant uuid := (p_match->>'my_archetype_id')::uuid;
  saved_id uuid;
  saved_at timestamptz;
begin
  if owner_id is null or auth.jwt()->'is_anonymous' is distinct from 'false'::jsonb then
    raise exception 'Members only' using errcode = '42501';
  end if;
  if (p_id is null) = (p_request_id is null) or (p_build_id is not null and archetype is null) then
    raise exception 'Invalid request' using errcode = '23514';
  end if;
  if p_id is null then
    insert into public.matches as m (user_id,request_id,environment_id,my_deck_id,opponent_deck_id,
        my_archetype_id,opponent_archetype_id,turn_order,result,rank_tier,master_group,grandmaster_rating)
      values(owner_id,p_request_id,(p_match->>'environment_id')::uuid,(p_match->>'my_deck_id')::uuid,
        (p_match->>'opponent_deck_id')::uuid,archetype,(p_match->>'opponent_archetype_id')::uuid,
        (p_match->>'turn_order')::public.turn_order,(p_match->>'result')::public.match_result,
        p_match->>'rank_tier',p_match->>'master_group',p_match->>'grandmaster_rating')
      on conflict (user_id,request_id) do nothing returning m.id,m.created_at into saved_id,saved_at;
    if saved_id is null then return; end if;
    if archetype is not null then perform public.set_member_deck(archetype,null,p_build_id); end if;
  else
    update public.matches m set
      environment_id=(p_match->>'environment_id')::uuid,my_deck_id=(p_match->>'my_deck_id')::uuid,
      opponent_deck_id=(p_match->>'opponent_deck_id')::uuid,my_archetype_id=archetype,
      opponent_archetype_id=(p_match->>'opponent_archetype_id')::uuid,
      turn_order=(p_match->>'turn_order')::public.turn_order,result=(p_match->>'result')::public.match_result,
      rank_tier=p_match->>'rank_tier',master_group=p_match->>'master_group',grandmaster_rating=p_match->>'grandmaster_rating'
      where m.id=p_id and m.user_id=owner_id returning m.id,m.created_at into saved_id,saved_at;
    if saved_id is null then return; end if;
    if p_build_id is not null and not exists (select from public.deck_builds b
        where b.id=p_build_id and b.user_id=owner_id and b.archetype_id=archetype
        and (not b.archived or exists (select from public.match_builds mb
          where mb.match_id=p_id and mb.build_id=b.id))) then
      raise exception 'Unknown build' using errcode = '23514';
    end if;
    delete from public.match_builds where match_id=p_id and user_id=owner_id;
  end if;
  if p_build_id is not null then
    insert into public.match_builds(match_id,archetype_id,build_id) values(saved_id,archetype,p_build_id);
  end if;
  return query select saved_id,saved_at;
end $$;
revoke all on function public.check_member_build(), public.activate_member_build(), public.clear_obsolete_build(),
  public.set_member_deck(uuid,boolean,uuid), public.save_member_match(jsonb,uuid,uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function public.set_member_deck(uuid,boolean,uuid), public.save_member_match(jsonb,uuid,uuid,uuid) to authenticated;
-- Member-only breakdown. Keep the same direct, archetype-based filters and
-- inclusive time bounds as get_analysis_aggregates_v3/v4. Never reverse a match.
create function public.get_my_build_stats(
  p_environment_id uuid,
  p_my_deck_ids uuid[],
  p_opponent_deck_ids uuid[],
  p_result public.match_result,
  p_turn_order public.turn_order,
  p_played_from timestamptz,
  p_played_to timestamptz,
  p_rank_filters text[]
) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $stats$
declare
  member_id constant uuid := auth.uid();
begin
  if member_id is null or (auth.jwt() -> 'is_anonymous') is distinct from 'false'::jsonb then
    raise exception 'Member access required' using errcode = '42501';
  end if;
  if (p_my_deck_ids is not null and (
      array_ndims(p_my_deck_ids) is distinct from 1 or cardinality(p_my_deck_ids) not between 1 and 60
      or exists (select from unnest(p_my_deck_ids) d where d is null)))
    or (p_opponent_deck_ids is not null and (
      array_ndims(p_opponent_deck_ids) is distinct from 1 or cardinality(p_opponent_deck_ids) not between 1 and 60
      or exists (select from unnest(p_opponent_deck_ids) d where d is null)))
    or p_rank_filters is null or array_ndims(p_rank_filters) is distinct from 1
    or cardinality(p_rank_filters) not between 1 and 17
    or exists (select from unnest(p_rank_filters) f where f is null or f not in (
      'unranked', 'beginner', 'd', 'c', 'b', 'a', 'aa',
      'master:emerald', 'master:topaz', 'master:ruby', 'master:sapphire', 'master:diamond',
      'grandmaster:none', 'grandmaster:epic', 'grandmaster:ultimate', 'grandmaster:legend', 'grandmaster:beyond'
    )) then
    raise exception 'Invalid selection' using errcode = '22023';
  end if;

  -- No second scan of matches for members who have never registered a build.
  if not exists (select from public.deck_builds where user_id = member_id) then
    return '[]'::jsonb;
  end if;
  return (
    with owned as (
      select id, archetype_id, name, archived
      from public.deck_builds
      where user_id = member_id
        and (p_my_deck_ids is null or archetype_id = any(p_my_deck_ids))
    ), counts as (
      select coalesce(m.my_archetype_id, m.my_deck_id) as deck_id, mb.build_id,
        count(*) as total, count(*) filter (where m.result = 'win') as wins
      from public.matches m
      left join public.match_builds mb on mb.match_id = m.id
        and mb.user_id = m.user_id and mb.archetype_id = m.my_archetype_id
      where m.user_id = member_id
        and coalesce(m.my_archetype_id, m.my_deck_id) in (select archetype_id from owned)
        and (p_environment_id is null or m.environment_id = p_environment_id)
        and (p_my_deck_ids is null or m.my_archetype_id = any(p_my_deck_ids))
        and (p_opponent_deck_ids is null or m.opponent_archetype_id = any(p_opponent_deck_ids))
        and (p_result is null or m.result = p_result)
        and (p_turn_order is null or m.turn_order = p_turn_order)
        and (p_played_from is null or m.played_at >= p_played_from)
        and (p_played_to is null or m.played_at <= p_played_to)
        and (case when m.rank_tier is null then 'unranked'
              when m.rank_tier = 'master' then 'master:' || m.master_group
              when m.rank_tier = 'grandmaster' then 'grandmaster:' || m.grandmaster_rating
              else m.rank_tier end) = any(p_rank_filters)
      group by 1, 2
    ), breakdown as (
      select b.archetype_id as deck_id, b.id as build_id, b.name, b.archived,
        coalesce(c.total, 0) as total, coalesce(c.wins, 0) as wins
      from owned b left join counts c on c.deck_id = b.archetype_id and c.build_id = b.id
      where not b.archived or c.total > 0
      union all
      select deck_id, null, null, false, total, wins from counts where build_id is null
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'deckId', deck_id, 'buildId', build_id, 'name', name, 'archived', archived, 'total', total, 'wins', wins
    ) order by deck_id, build_id is null, total desc, name, build_id), '[]'::jsonb) from breakdown
  );
end;
$stats$;
revoke all on function public.get_my_build_stats(uuid, uuid[], uuid[], public.match_result, public.turn_order, timestamptz, timestamptz, text[]) from public, anon, authenticated, service_role;
grant execute on function public.get_my_build_stats(uuid, uuid[], uuid[], public.match_result, public.turn_order, timestamptz, timestamptz, text[]) to authenticated;

notify pgrst, 'reload schema';
commit;
