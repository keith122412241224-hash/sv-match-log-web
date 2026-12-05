begin;
set local lock_timeout = '3s';

create table private.environment_reports (
  slug text primary key,
  environment_id uuid not null,
  run_id uuid not null,
  edition uuid not null unique,
  source_at timestamptz not null,
  source_payload jsonb not null,
  source_revoked boolean not null default false,
  facts jsonb not null,
  period tstzrange not null,
  draft jsonb not null,
  approved jsonb,
  revision integer not null default 1,
  published_at timestamptz,
  updated_at timestamptz,
  unique(environment_id,run_id,source_at),
  foreign key(environment_id,run_id) references public.environment_review_runs(environment_id,id)
);
create index environment_reports_public_date on private.environment_reports(published_at desc,slug) where approved is not null;
create table private.environment_report_history (
  slug text not null references private.environment_reports,
  revision integer not null,
  action text not null,
  actor uuid,
  recorded_at timestamptz not null default clock_timestamp(),
  draft jsonb not null,
  approved jsonb,
  primary key(slug,revision)
);
alter table private.environment_reports enable row level security;
alter table private.environment_report_history enable row level security;
revoke all on private.environment_reports, private.environment_report_history from public,anon,authenticated,service_role;

-- Only read the immutable run and the reviewed member edition. Older snapshots have
-- a conservative lower bound for distinct opponent-side authors (all authors minus pilots).
create function private.report_facts(s jsonb, release jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare
  period_data jsonb := s;
  evidence jsonb;
  has_week boolean := s#>'{weekly,reportEvidence}' is not null;
  start_at text := s->>'periodStart';
  result jsonb;
begin
  if s->'ranks' is distinct from '["unranked","beginner","d","c","b","a","aa","master:emerald","master:topaz","master:ruby","master:sapphire","master:diamond","grandmaster:none","grandmaster:epic","grandmaster:ultimate","grandmaster:legend","grandmaster:beyond"]'::jsonb
    or s->>'periodStart' is distinct from release#>>'{snapshot,periodStart}'
    or s->>'asOf' is distinct from release#>>'{snapshot,asOf}'
    or s->>'environmentId' is distinct from release#>>'{snapshot,environmentId}' then
    raise exception '集計条件が一致しません。';
  end if;
  if has_week then
    period_data := s->'weekly';
    evidence := period_data->'reportEvidence';
    start_at := period_data->>'start';
  else
    evidence := s;
  end if;
  if not coalesce((evidence->>'contributors')::int >= 3 and (period_data->>'matchCount')::int >= 10,false)
    or start_at is null or start_at::timestamptz >= (s->>'asOf')::timestamptz
    or start_at::timestamptz < (s->>'periodStart')::timestamptz then
    raise exception '公開に必要な期間・戦績・登録者の根拠がありません。';
  end if;
  with decks as (
    select full_deck->>'deckId' as id, full_deck->>'name' as name,
      (d->>'encounters')::int encounters, (d->>'encounterRate')::numeric encounter_rate,
      (d->>'winRate')::numeric win_rate,
      (b->>'registrations')::int registrations, (b->>'contributors')::int authors,
      case when has_week then (b->>'opponentContributors')::int
        else (b->>'contributors')::int - (b->>'pilots')::int end opponent_authors
    from jsonb_array_elements(s->'decks') full_deck
    join jsonb_array_elements(period_data->'decks') d on d->>'deckId'=full_deck->>'deckId'
    left join jsonb_array_elements(evidence->'decks') b on b->>'deckId'=full_deck->>'deckId'
    where full_deck->'isOther'='false'::jsonb
  ), ranks as (
    select 'encounters' kind, name, encounter_rate rate,
      row_number() over(order by encounters desc,id collate "C") pos,
      coalesce(encounters>=10 and opponent_authors>=3 and encounter_rate between 0 and 100,false) safe
    from decks where encounters>0
    union all
    select 'wins',name,win_rate,row_number() over(order by win_rate desc,registrations desc,id collate "C"),
      coalesce(authors>=3 and win_rate between 0 and 100,false)
    from decks where registrations>=10 and win_rate is not null
  ), prefix as (
    select *,bool_and(safe) over(partition by kind order by pos) visible from ranks where pos<=5
  ), tiers as (
    select d->>'name' name,d->>'className' class_name,coalesce((a->>'tier')::int,5) tier,
      (d->>'encounterRate')::numeric encounter,ord
    from jsonb_array_elements(release#>'{snapshot,decks}') d
    join jsonb_array_elements(release#>'{evaluation,decks}') with ordinality ev(a,ord) on a->>'deckId'=d->>'deckId'
    where (a->>'tier' is null or (a->>'tier')::int between 1 and 5)
      and not (d->>'deckId'='5fa97cd2-2607-4d66-bfb2-d8db0cd85914' and a->>'tier' is null and exists (
        select 1 from jsonb_array_elements(release#>'{snapshot,decks}') other
        where other->>'deckId'='45ac59ea-037c-4b2f-8334-9bdd3839f4c3' and other->>'name'=d->>'name' and other->>'className'=d->>'className'))
  )
  select jsonb_build_object('environment',s->>'environmentName','start',start_at,'end',s->>'asOf',
    'total',(period_data->>'matchCount')::int,'tierStart',s->>'periodStart',
    'encounters',coalesce((select jsonb_agg(jsonb_build_object('name',name,'rate',round(rate,1)) order by pos) from prefix where kind='encounters' and visible),'[]'),
    'wins',coalesce((select jsonb_agg(jsonb_build_object('name',name,'rate',round(rate,1)) order by pos) from prefix where kind='wins' and visible),'[]'),
    'tiers',coalesce((select jsonb_agg(jsonb_build_object('name',name,'className',class_name,'tier',tier) order by tier,encounter desc nulls last,ord) from tiers),'[]'))
  into result;
  return result;
end $$;

create function private.environment_report_audit() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into private.environment_report_history(slug,revision,action,actor,draft,approved)
  values (new.slug,new.revision,case when tg_op='INSERT' then 'create'
    when new.source_revoked and not old.source_revoked then 'source_stop'
    when new.approved is null and old.approved is not null then 'stop'
    when new.approved is distinct from old.approved then 'publish' else 'save' end,
    auth.uid(),new.draft,new.approved);
  return new;
end $$;
create trigger environment_report_audit after insert or update on private.environment_reports
for each row execute function private.environment_report_audit();

-- A replacement is an archive event. Only an explicit withdrawal revokes the source.
create function private.environment_report_revoke() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.active and (tg_op='DELETE' or not new.active) then
    update private.environment_reports set approved=null,source_revoked=true,revision=revision+1
    where environment_id=old.environment_id and run_id=old.run_id and source_at=old.source_published_at and not source_revoked;
  end if;
  return null;
end $$;
create trigger environment_report_source_stop after update or delete on public.environment_review_member_releases
for each row execute function private.environment_report_revoke();

-- The editor can also withdraw the underlying confirmed evaluation independently.
create function private.environment_report_withdraw() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update private.environment_reports set approved=null,source_revoked=true,revision=revision+1
    where environment_id=old.environment_id and run_id=old.run_id and source_at=old.published_at and not source_revoked;
  return null;
end $$;
create trigger environment_report_evaluation_withdraw after delete on public.environment_review_publications
for each row execute function private.environment_report_withdraw();

create function private.read_environment_reports(p_slug text) returns jsonb
language sql stable security definer set search_path='' as $$
  select case when p_slug is null then
    (select coalesce(jsonb_agg(jsonb_build_object('slug',slug,'title',approved->>'title','summary',approved->>'summary',
      'environment',facts->>'environment','publishedAt',published_at,'updatedAt',updated_at) order by published_at desc,slug),'[]')
     from private.environment_reports where approved is not null and not source_revoked)
  else (select approved || jsonb_build_object('slug',slug,'facts',facts,'publishedAt',published_at,'updatedAt',updated_at)
    from private.environment_reports where slug=p_slug and approved is not null and not source_revoked) end
$$;
create function public.get_environment_reports(p_slug text default null) returns jsonb
language sql stable security invoker set search_path='' return private.read_environment_reports(p_slug);

create function private.manage_environment_report(p_environment uuid,p_action text,p_edition uuid,p_revision integer,p_text jsonb,p_confirmed boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  item private.environment_reports%rowtype;
  rel public.environment_review_member_releases%rowtype;
  frozen jsonb;
  extracted jsonb;
  stamp timestamptz;
begin
  perform private.require_environment_review_admin();
  if p_action='list' then
    return (select coalesce(jsonb_agg(jsonb_build_object('edition',edition,'slug',slug,'title',draft->>'title',
      'active',approved is not null,'revoked',source_revoked) order by period desc,slug),'[]')
      from private.environment_reports where environment_id=p_environment);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('environment_review:'||p_environment::text,0));
  select * into item from private.environment_reports where environment_id=p_environment and edition=p_edition;
  if p_action='create' then
    select * into strict rel from public.environment_review_member_releases
      where environment_id=p_environment and active and edition=p_edition;
    if exists(select 1 from public.environment_review_events where environment_id=p_environment and run_id=rel.run_id
      and action='withdraw' and created_at>=rel.source_published_at) then raise exception '元となる確定版は停止されています。'; end if;
    if item.slug is null then
      select snapshot into strict frozen from public.environment_review_runs where environment_id=p_environment
        and id=rel.run_id and as_of=rel.as_of and snapshot->>'snapshotId'=id::text
        and snapshot->>'environmentId'=p_environment::text and (snapshot->>'asOf')::timestamptz=rel.as_of;
      extracted := private.report_facts(frozen,rel.payload);
      insert into private.environment_reports(slug,environment_id,run_id,edition,source_at,source_payload,facts,period,draft)
      values(to_char(rel.as_of at time zone 'Asia/Tokyo','YYYY-MM-DD')||'-'||gen_random_uuid()::text,p_environment,
        rel.run_id,rel.edition,rel.source_published_at,rel.payload,extracted,
        tstzrange((extracted->>'start')::timestamptz,rel.as_of,'[)'),
        jsonb_build_object('title',(extracted->>'environment')||' 環境レポート','summary','','overview','','highlights',''))
      returning * into item;
    end if;
  elsif item.slug is null then raise exception '対象のレポートがありません。';
  elsif p_action='read' then null;
  else
    if item.source_revoked or item.revision is distinct from p_revision then
      raise exception '元版が停止されたか、別の操作で更新されました。再読込してください。' using errcode='40001';
    end if;
    if p_action='save' then
      if jsonb_typeof(p_text) is distinct from 'object' or not(p_text ?& array['title','summary','overview','highlights'])
        or (p_text - array['title','summary','overview','highlights']) <> '{}' or exists (
          select 1 from jsonb_each(p_text) v where jsonb_typeof(v.value)<>'string')
        or length(btrim(p_text->>'title')) not between 1 and 120 or length(p_text->>'summary')>300
        or length(p_text->>'overview')>6000 or length(p_text->>'highlights')>3000 then raise exception '文章の項目または長さを確認してください。'; end if;
      update private.environment_reports set draft=p_text, revision=revision+1 where slug=item.slug returning * into item;
    elsif p_action='publish' and p_confirmed is true then
      if nullif(btrim(item.draft->>'summary'),'') is null or nullif(btrim(item.draft->>'overview'),'') is null
        or item.approved=item.draft then raise exception '概要と総評を保存し、変更のある版を確認してください。'; end if;
      if exists(select 1 from private.environment_reports other where other.environment_id=p_environment
        and other.slug<>item.slug and other.published_at is not null and other.period && item.period) then
        raise exception '公開履歴と集計期間が重なります。差分からの少数推測を防ぐため別の期間を使用してください。'; end if;
      stamp:=clock_timestamp();
      update private.environment_reports set approved=draft,published_at=coalesce(published_at,stamp),
        updated_at=stamp,revision=revision+1 where slug=item.slug returning * into item;
    elsif p_action='stop' and p_confirmed is true and item.approved is not null then
      update private.environment_reports set approved=null,revision=revision+1 where slug=item.slug returning * into item;
    else raise exception '操作内容と明示的な承認を確認してください。'; end if;
  end if;
  return jsonb_build_object('slug',item.slug,'edition',item.edition,'run',item.run_id,'sourceAt',item.source_at,
    'facts',item.facts,'draft',item.draft,'revision',item.revision,'active',item.approved is not null,
    'publishedAt',item.published_at,'revoked',item.source_revoked,'sourceOverview',item.source_payload#>>'{evaluation,overview,facts}',
    'history',(select jsonb_agg(jsonb_build_object('revision',revision,'action',action,'at',recorded_at) order by revision desc)
      from private.environment_report_history where slug=item.slug));
end $$;
create function public.manage_environment_report(p_environment uuid,p_action text,p_edition uuid default null,
  p_revision integer default null,p_text jsonb default null,p_confirmed boolean default false)
returns jsonb language sql security invoker set search_path=''
return private.manage_environment_report(p_environment,p_action,p_edition,p_revision,p_text,p_confirmed);

revoke all on function private.report_facts(jsonb,jsonb), private.environment_report_audit(), private.environment_report_revoke(), private.environment_report_withdraw(),
 private.read_environment_reports(text),public.get_environment_reports(text),
 private.manage_environment_report(uuid,text,uuid,integer,jsonb,boolean),public.manage_environment_report(uuid,text,uuid,integer,jsonb,boolean)
 from public, anon, authenticated, service_role;
grant execute on function private.read_environment_reports(text),public.get_environment_reports(text) to anon,authenticated;
grant execute on function private.manage_environment_report(uuid,text,uuid,integer,jsonb,boolean),public.manage_environment_report(uuid,text,uuid,integer,jsonb,boolean) to authenticated;
commit;
