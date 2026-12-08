create table public.review_sessions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null,
  day date not null,
  ordinal integer not null check (ordinal > 0),
  primary key (user_id, session_id),
  unique (user_id, day, ordinal)
);
alter table public.review_sessions enable row level security;
revoke all on public.review_sessions from public, anon, authenticated;
create function public.complete_review(p_session uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare owner uuid := auth.uid(); zone text; today date; result integer;
begin
  select timezone into strict zone from public.profiles where id=owner for update;
  select ordinal into result from public.review_sessions where user_id=owner and session_id=p_session;
  if found then return result; end if;
  today := (now() at time zone zone)::date;
  select coalesce(max(ordinal),0)+1 into result from public.review_sessions where user_id=owner and day=today;
  insert into public.review_sessions values(owner,p_session,today,result);
  return result;
end $$;
revoke all on function public.complete_review(uuid) from public, anon;
grant execute on function public.complete_review(uuid) to authenticated;
