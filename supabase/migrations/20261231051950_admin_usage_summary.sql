-- Read-only, site-wide usage. The caller's grants and matches RLS still apply.
-- No identifiers or individual matches are returned or persisted.
create function public.get_admin_usage_summary(p_days integer default 28)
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
  )
  select jsonb_build_object(
    'days', p_days, 'asOf', v_as_of,
    'today', (select jsonb_build_object('users', users, 'matches', matches) from daily where d = v_today),
    'current', (select summary from summaries where label = 'current'),
    'previous', (select summary from summaries where label = 'previous'),
    'daily', (select jsonb_agg(jsonb_build_object(
      'date', d, 'users', users, 'matches', matches, 'first', first_count
    ) order by d) from daily where d < v_today)
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function public.get_admin_usage_summary(integer) from public, anon, authenticated, service_role;
grant execute on function public.get_admin_usage_summary(integer) to authenticated;
