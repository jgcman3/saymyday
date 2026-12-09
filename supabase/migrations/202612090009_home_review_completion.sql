alter table public.review_sessions add column home_round boolean not null default false;

create function public.complete_review(p_session uuid, p_home_round boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare owner uuid := auth.uid(); zone text; today date; result integer;
begin
  select timezone into strict zone from public.profiles where id=owner for update;
  select ordinal into result from public.review_sessions where user_id=owner and session_id=p_session;
  if found then
    if p_home_round then
      update public.review_sessions set home_round=true where user_id=owner and session_id=p_session and not home_round;
    end if;
    return result;
  end if;
  today := (now() at time zone zone)::date;
  select coalesce(max(ordinal),0)+1 into result from public.review_sessions where user_id=owner and day=today;
  insert into public.review_sessions(user_id,session_id,day,ordinal,home_round)
    values(owner,p_session,today,result,p_home_round);
  return result;
end $$;

create or replace function public.complete_review(p_session uuid) returns integer
language sql security definer set search_path = '' as $$
  select public.complete_review(p_session,false);
$$;

create function public.today_learning_status()
returns table(day date, registered integer, home_reviewed boolean)
language sql stable security definer set search_path = '' as $$
  with learner as (
    select id,(now() at time zone timezone)::date as day from public.profiles where id=auth.uid()
  )
  select p.day,
    (select count(*)::int from public.quota_ledger q where q.user_id=p.id and q.day=p.day),
    exists(select 1 from public.review_sessions r where r.user_id=p.id and r.day=p.day and r.home_round)
  from learner p;
$$;

revoke execute on function public.complete_review(uuid,boolean), public.today_learning_status() from public,anon;
grant execute on function public.complete_review(uuid,boolean), public.today_learning_status() to authenticated;
