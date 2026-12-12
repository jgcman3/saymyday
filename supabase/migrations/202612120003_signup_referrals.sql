begin;

alter table public.profiles add column signup_inviter_id uuid
  references public.profiles(id) on delete set null check (signup_inviter_id <> id);
create index profiles_signup_inviter on public.profiles(signup_inviter_id) where signup_inviter_id is not null;

drop function public.onboard(text,text,text,text,text);
create function public.onboard(p_source text, p_target text, p_timezone text, p_name text,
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

create or replace function public.acknowledge_onboarding_welcome() returns void
language plpgsql security definer set search_path = '' as $$
declare
  invitee uuid := auth.uid();
  inviter uuid;
begin
  select signup_inviter_id into inviter from public.profiles
    where id = invitee and onboarding_welcome_pending and starter_step is null;
  if not found then return; end if;

  if inviter is not null then
    -- Take the same lock order as friend acceptance before updating two profiles.
    perform id from public.profiles where id in (inviter, invitee) order by id for no key update;
  end if;
  update public.profiles
    set onboarding_welcome_pending = false
    where id = invitee and onboarding_welcome_pending and starter_step is null
      and account_deletion_requested_at is null
    returning signup_inviter_id into inviter;
  if inviter is null then return; end if;

  update public.profiles set invite_remaining = invite_remaining + 10
    where id = inviter and account_deletion_requested_at is null;
  if not found then return; end if;

  insert into public.friendships(inviter_id, invited_id) values(inviter, invitee)
    on conflict do nothing;
end $$;

create or replace function public.accept_friend_invite(p_code uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  invitee uuid := auth.uid();
  inviter uuid;
  locked_profiles integer;
begin
  if invitee is null then raise exception 'profile_required'; end if;
  select id into inviter from public.profiles
    where friend_invite_code = p_code and account_deletion_requested_at is null;
  if not found then raise exception 'invalid_friend_code'; end if;
  if inviter = invitee then raise exception 'self_friend_invite'; end if;

  perform id from public.profiles where id in (inviter, invitee) and account_deletion_requested_at is null
    and (id <> invitee or (starter_step is null and not onboarding_welcome_pending))
    order by id for update;
  get diagnostics locked_profiles = row_count;
  if locked_profiles <> 2 then raise exception 'profile_required'; end if;

  insert into public.friendships(inviter_id, invited_id) values(inviter, invitee)
    on conflict do nothing;
  return found;
end $$;

revoke execute on function public.onboard(text,text,text,text,text,uuid) from public, anon;
grant execute on function public.onboard(text,text,text,text,text,uuid) to authenticated;

commit;
