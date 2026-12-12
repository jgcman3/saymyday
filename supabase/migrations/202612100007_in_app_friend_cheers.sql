begin;

alter table public.friend_reactions
  add column sent_at timestamptz,
  drop constraint friend_reactions_reaction_check,
  add check (reaction in ('clap', 'fire', 'heart', 'candy', 'cheer')),
  add check (reaction <> 'cheer' or sent_at is not null);
create index friend_cheers_for_today on public.friend_reactions(recipient_id, sent_at, id) where sent_at is not null;

revoke execute on function public.claim_friend_reaction(uuid,uuid,text) from service_role;
revoke execute on function public.register_friend_push_token(text,text), public.unregister_friend_push_token(text) from authenticated;

create function public.send_friend_cheer(p_friend uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  sender_id uuid := auth.uid();
  sent_at timestamptz := statement_timestamp();
begin
  if sender_id is null or p_friend is null or sender_id = p_friend or not exists (
    select 1 from public.friendships
    where least(inviter_id, invited_id) = least(sender_id, p_friend)
      and greatest(inviter_id, invited_id) = greatest(sender_id, p_friend)
  ) then
    raise exception 'friend_not_found';
  end if;

  insert into public.friend_reactions(sender_id, recipient_id, day, reaction, sent_at)
    select p.id, p_friend, (sent_at at time zone p.timezone)::date, 'cheer', sent_at
    from public.profiles p where p.id = sender_id
    on conflict on constraint friend_reactions_sender_id_recipient_id_day_key do nothing;
  if not found then raise exception 'reaction_already_sent'; end if;
end $$;

create function public.today_friend_cheers()
returns table(id uuid, friend_id uuid, display_name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select r.id, sender.id, sender.friend_name, public.friend_avatar_url(sender.id)
  from public.profiles viewer
  cross join lateral (select (now() at time zone viewer.timezone)::date as day) local_day
  join public.friend_reactions r on r.recipient_id = viewer.id
    and r.sent_at >= (local_day.day::timestamp at time zone viewer.timezone)
    and r.sent_at < ((local_day.day + 1)::timestamp at time zone viewer.timezone)
  join public.profiles sender on sender.id = r.sender_id
  where viewer.id = auth.uid() and r.reaction = 'cheer'
  order by r.sent_at, r.id;
$$;

revoke execute on function public.send_friend_cheer(uuid), public.today_friend_cheers() from public, anon;
grant execute on function public.send_friend_cheer(uuid), public.today_friend_cheers() to authenticated;

commit;
