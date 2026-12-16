begin;

create or replace function public.complete_signup(p_source text, p_target text, p_timezone text, p_name text,
  p_signup_source text default null, p_invite_code uuid default null)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  invitee uuid := auth.uid();
  inviter uuid;
  result public.profiles;
begin
  if invitee is null then raise exception 'unauthorized'; end if;
  if not exists (select 1 from pg_timezone_names where name = p_timezone) then raise exception 'invalid_timezone'; end if;
  select * into result from public.profiles where id = invitee;
  if found then return result; end if;

  if p_invite_code is not null then
    select id into inviter from public.profiles
    where friend_invite_code = p_invite_code and account_deletion_requested_at is null
    for key share;
    if not found then raise exception 'invalid_friend_code'; end if;
    if inviter = invitee then raise exception 'self_friend_invite'; end if;
  end if;

  insert into public.profiles(id, source_language, target_language, timezone, friend_name,
    signup_source, signup_inviter_id, starter_step)
  values(invitee, p_source, p_target, p_timezone, public.valid_friend_name(p_name),
    case when inviter is not null then 'friend' else p_signup_source end, inviter, 0)
  on conflict(id) do nothing;
  select * into strict result from public.profiles where id = invitee;
  return result;
end $$;

revoke execute on function public.complete_signup(text,text,text,text,text,uuid) from public, anon;
grant execute on function public.complete_signup(text,text,text,text,text,uuid) to authenticated;

-- TestFlight build 18 still sends the age confirmation parameter.
create or replace function public.onboard(p_source text, p_target text, p_timezone text, p_name text,
  p_age_confirmed boolean, p_signup_source text default null, p_invite_code uuid default null)
returns public.profiles
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'unauthorized'; end if;
  if p_age_confirmed is not true then raise exception 'age_confirmation_required'; end if;
  return public.complete_signup(p_source, p_target, p_timezone, p_name, p_signup_source, p_invite_code);
end $$;

revoke execute on function public.onboard(text,text,text,text,boolean,text,uuid) from public, anon;
grant execute on function public.onboard(text,text,text,text,boolean,text,uuid) to authenticated;

commit;
