begin;

alter table public.profiles add column learning_started_day date;

create function public.mark_learning_started() returns void
language sql security definer set search_path = '' as $$
  update public.profiles p
  set learning_started_day = (statement_timestamp() at time zone p.timezone)::date
  where p.id = auth.uid()
    and coalesce(p.learning_started_day, '-infinity'::date) < (statement_timestamp() at time zone p.timezone)::date;
$$;

revoke execute on function public.mark_learning_started() from public, anon;
grant execute on function public.mark_learning_started() to authenticated;

create or replace function public.friend_activity(p_user uuid)
returns table(friend_id uuid, display_name text, target_language text, study_day date, studied_today boolean)
language sql stable set search_path = '' as $$
  with friends(id) as (
    select invited_id from public.friendships where inviter_id = p_user
    union all
    select inviter_id from public.friendships where invited_id = p_user
  )
  select p.id, p.friend_name, p.target_language, d.day,
    coalesce(p.learning_started_day = d.day, false) or exists (
      select 1 from public.daily_progress a where a.user_id = p.id and a.day = d.day and a.practiced > 0
    ) or exists (
      select 1 from public.quota_ledger q where q.user_id = p.id and q.day = d.day
    )
  from friends f
  join public.profiles p on p.id = f.id
  cross join lateral (select (now() at time zone p.timezone)::date as day) d;
$$;

commit;
