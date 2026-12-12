begin;

create table public.friend_push_devices (
  token text primary key check (length(token) <= 256 and token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$'),
  user_id uuid not null references public.profiles(id) on delete cascade
);
create index friend_push_devices_user on public.friend_push_devices(user_id);

create table public.friend_reactions (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  reaction text not null check (reaction in ('clap', 'fire', 'heart', 'candy')),
  unique(sender_id, recipient_id, day),
  check (sender_id <> recipient_id)
);
create index friend_reactions_recipient on public.friend_reactions(recipient_id);

alter table public.friend_push_devices enable row level security;
alter table public.friend_reactions enable row level security;
revoke all on public.friend_push_devices, public.friend_reactions from public, anon, authenticated;
grant select, delete on public.friend_push_devices, public.friend_reactions to service_role;

create function public.register_friend_push_token(p_token text, p_previous_token text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
begin
  if not exists (select 1 from public.profiles where id = owner_id) then
    raise exception 'profile_required';
  end if;
  if p_token is null or length(p_token) > 256 or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$' then
    raise exception 'invalid_push_token';
  end if;

  insert into public.friend_push_devices(token, user_id) values (p_token, owner_id)
    on conflict (token) do update set user_id = excluded.user_id;
  delete from public.friend_push_devices
    where user_id = owner_id and token = p_previous_token and token <> p_token;
end $$;

create function public.unregister_friend_push_token(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.friend_push_devices where token = p_token and user_id = auth.uid();
$$;

create function public.claim_friend_reaction(p_sender uuid, p_recipient uuid, p_reaction text)
returns table(reaction_id uuid, sender_name text, tokens text[])
language plpgsql security definer set search_path = '' as $$
declare
  sender public.profiles%rowtype;
  study_day date;
begin
  if p_reaction is null or p_reaction not in ('clap', 'fire', 'heart', 'candy') then
    raise exception 'invalid_reaction';
  end if;
  if not exists (
    select 1 from public.friendships
    where least(inviter_id, invited_id) = least(p_sender, p_recipient)
      and greatest(inviter_id, invited_id) = greatest(p_sender, p_recipient)
  ) then
    raise exception 'friend_not_found';
  end if;

  select * into strict sender from public.profiles where id = p_sender;
  study_day := (now() at time zone sender.timezone)::date;
  if exists (select 1 from public.friend_reactions
      where sender_id = p_sender and recipient_id = p_recipient and day = study_day) then
    raise exception 'reaction_already_sent';
  end if;

  select array_agg(token order by token) into tokens from public.friend_push_devices where user_id = p_recipient;
  if tokens is null then raise exception 'friend_notifications_disabled'; end if;

  insert into public.friend_reactions(sender_id, recipient_id, day, reaction)
    values (p_sender, p_recipient, study_day, p_reaction)
    on conflict (sender_id, recipient_id, day) do nothing returning id into reaction_id;
  if not found then raise exception 'reaction_already_sent'; end if;
  sender_name := sender.friend_name;
  return next;
end $$;

create function public.friend_avatar_url(p_user uuid)
returns text language sql stable set search_path = '' as $$
  select candidate.url
  from auth.identities i
  cross join lateral (values
    (i.identity_data->>'avatar_url', 1),
    (i.identity_data->>'picture', 2)
  ) candidate(url, priority)
  where i.user_id = p_user and i.provider = 'google'
    and candidate.url ~ '^https://lh[0-9]+[.]googleusercontent[.]com/'
  order by i.last_sign_in_at desc nulls last, candidate.priority, i.id
  limit 1;
$$;

drop function public.list_friends();
create function public.list_friends()
returns table(friend_id uuid, display_name text, target_language text, longest_streak integer,
  peak_remembered integer, studied_today boolean, avatar_url text, reacted_today boolean)
language sql stable security definer set search_path = '' as $$
  select f.friend_id, f.display_name, f.target_language, coalesce(s.longest, 0),
    coalesce(l.peak_remembered, 0), f.studied_today, public.friend_avatar_url(f.friend_id),
    exists (
      select 1 from public.friend_reactions r
      where r.sender_id = viewer.id and r.recipient_id = f.friend_id
        and r.day = (now() at time zone viewer.timezone)::date
    )
  from public.profiles viewer
  cross join lateral public.friend_activity(viewer.id) f
  left join public.language_progress l on l.user_id = f.friend_id and l.target_language = f.target_language
  left join lateral (
    select max(days)::integer as longest
    from (
      select count(*) as days
      from (
        select d.day - row_number() over (order by d.day)::integer as run
        from public.daily_progress d where d.user_id = f.friend_id and d.day <= f.study_day
      ) streak_days
      group by run
    ) streaks
  ) s on true
  where viewer.id = auth.uid()
  order by f.studied_today desc, f.display_name, f.friend_id;
$$;

create or replace function public.today_active_friends(p_limit integer default 3, p_offset integer default 0)
returns table(friend_id uuid, display_name text, active_total integer, avatar_url text)
language sql stable security definer set search_path = '' as $$
  with active as (
    select f.friend_id, f.display_name, count(*) over ()::integer as active_total
    from public.friend_activity(auth.uid()) f
    where f.studied_today
    order by f.display_name, f.friend_id
    limit greatest(1, least(coalesce(p_limit, 3), 100))
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select a.friend_id, a.display_name, a.active_total, public.friend_avatar_url(a.friend_id)
  from active a
  order by a.display_name, a.friend_id;
$$;

revoke execute on function public.claim_friend_reaction(uuid,uuid,text), public.friend_avatar_url(uuid)
  from public, anon, authenticated;
grant execute on function public.claim_friend_reaction(uuid,uuid,text) to service_role;
revoke execute on function public.list_friends(), public.register_friend_push_token(text,text),
  public.unregister_friend_push_token(text) from public, anon;
grant execute on function public.list_friends(), public.register_friend_push_token(text,text),
  public.unregister_friend_push_token(text) to authenticated;

commit;
