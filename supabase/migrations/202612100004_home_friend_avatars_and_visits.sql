begin;

alter table public.profiles rename column learning_started_day to last_app_entry_day;

create function public.record_app_entry() returns void
language sql security definer set search_path = '' as $$
  update public.profiles p
  set last_app_entry_day = (statement_timestamp() at time zone p.timezone)::date
  where p.id = auth.uid()
    and coalesce(p.last_app_entry_day, '-infinity'::date) < (statement_timestamp() at time zone p.timezone)::date;
$$;

create or replace function public.mark_learning_started() returns void
language sql security definer set search_path = '' as $$
  select public.record_app_entry();
$$;

revoke execute on function public.record_app_entry() from public, anon;
grant execute on function public.record_app_entry() to authenticated;

create or replace function public.friend_activity(p_user uuid)
returns table(friend_id uuid, display_name text, target_language text, study_day date, studied_today boolean)
language sql stable set search_path = '' as $$
  with friends(id) as (
    select invited_id from public.friendships where inviter_id = p_user
    union all
    select inviter_id from public.friendships where invited_id = p_user
  )
  select p.id, p.friend_name, p.target_language, d.day,
    coalesce(p.last_app_entry_day = d.day, false) or exists (
      select 1 from public.daily_progress a where a.user_id = p.id and a.day = d.day and a.practiced > 0
    ) or exists (
      select 1 from public.quota_ledger q where q.user_id = p.id and q.day = d.day
    )
  from friends f
  join public.profiles p on p.id = f.id
  cross join lateral (select (now() at time zone p.timezone)::date as day) d;
$$;

drop function public.today_active_friends();
create function public.today_active_friends()
returns table(friend_id uuid, display_name text, active_total integer, avatar_url text)
language sql stable security definer set search_path = '' as $$
  with active as (
    select f.friend_id, f.display_name, count(*) over ()::integer as active_total
    from public.friend_activity(auth.uid()) f
    where f.studied_today
    order by f.display_name, f.friend_id
    limit 3
  )
  select a.friend_id, a.display_name, a.active_total, photo.url
  from active a
  left join lateral (
    select candidate.url
    from auth.identities i
    cross join lateral (values
      (i.identity_data->>'avatar_url', 1),
      (i.identity_data->>'picture', 2)
    ) candidate(url, priority)
    where i.user_id = a.friend_id and i.provider = 'google'
      and candidate.url ~ '^https://lh[0-9]+[.]googleusercontent[.]com/'
    order by i.last_sign_in_at desc nulls last, candidate.priority, i.id
    limit 1
  ) photo on true
  order by a.display_name, a.friend_id;
$$;

revoke execute on function public.today_active_friends() from public, anon;
grant execute on function public.today_active_friends() to authenticated;

commit;
