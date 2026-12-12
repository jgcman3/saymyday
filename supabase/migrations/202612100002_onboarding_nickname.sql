begin;

alter table public.profiles alter column friend_name set not null;
drop function public.onboard(text,text,text);

drop function public.prepare_friend_invite(text), public.accept_friend_invite(uuid,text);
create function public.prepare_friend_invite() returns uuid
language plpgsql security definer set search_path = '' as $$
declare code uuid;
begin
  update public.profiles
    set friend_invite_code = coalesce(friend_invite_code, gen_random_uuid())
    where id = auth.uid()
    returning friend_invite_code into code;
  if not found then raise exception 'profile_required'; end if;
  return code;
end $$;

create function public.accept_friend_invite(p_code uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  invitee uuid := auth.uid();
  inviter uuid;
  locked_profiles integer;
begin
  if invitee is null then raise exception 'profile_required'; end if;
  select id into inviter from public.profiles where friend_invite_code = p_code;
  if not found then raise exception 'invalid_friend_code'; end if;
  if inviter = invitee then raise exception 'self_friend_invite'; end if;

  perform id from public.profiles where id in (inviter, invitee) order by id for update;
  get diagnostics locked_profiles = row_count;
  if locked_profiles <> 2 then raise exception 'profile_required'; end if;

  insert into public.friendships(inviter_id, invited_id) values(inviter, invitee)
    on conflict do nothing;
  if not found then return false; end if;

  update public.profiles set invite_remaining = invite_remaining + 10 where id = inviter;
  return true;
end $$;

revoke execute on function public.prepare_friend_invite(), public.accept_friend_invite(uuid) from public, anon;
grant execute on function public.prepare_friend_invite(), public.accept_friend_invite(uuid) to authenticated;

commit;
