begin;

alter table public.review_sessions add column completed_at timestamptz;
alter table public.review_sessions alter column completed_at set default now();

create function public.today_learning_progress()
returns table(day date, registered integer, daytime_reviewed boolean, evening_reviewed boolean)
language sql stable security definer set search_path = '' as $$
  with learner as (
    select id, timezone, (now() at time zone timezone)::date as day
    from public.profiles where id=auth.uid()
  )
  select p.day,
    (select count(*)::int from public.quota_ledger q where q.user_id=p.id and q.day=p.day),
    reviews.daytime,
    reviews.evening
  from learner p
  cross join lateral (
    select coalesce(bool_or((r.completed_at at time zone p.timezone)::time < time '18:00'),false) as daytime,
      coalesce(bool_or((r.completed_at at time zone p.timezone)::time >= time '18:00'),false) as evening
    from public.review_sessions r where r.user_id=p.id and r.day=p.day
  ) reviews;
$$;

revoke execute on function public.today_learning_progress() from public, anon;
grant execute on function public.today_learning_progress() to authenticated;

commit;
