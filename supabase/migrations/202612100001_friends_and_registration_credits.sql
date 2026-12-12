begin;

alter table public.profiles
  add column friend_name text check (char_length(friend_name) between 1 and 24 and friend_name !~ '[[:cntrl:]]'),
  add column friend_invite_code uuid unique,
  add column invite_remaining integer not null default 0 check (invite_remaining >= 0);

create table public.friendships (
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  invited_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (inviter_id, invited_id),
  check (inviter_id <> invited_id)
);
create unique index friendships_pair on public.friendships (least(inviter_id, invited_id), greatest(inviter_id, invited_id));
create index friendships_invited on public.friendships (invited_id, inviter_id);
alter table public.friendships enable row level security;
revoke all on public.friendships from public, anon, authenticated;

create function public.valid_friend_name(p_name text) returns text
language plpgsql immutable set search_path = '' as $$
declare name text := btrim(p_name);
begin
  if name is null or char_length(name) not between 1 and 24 or name ~ '[[:cntrl:]]' then
    raise exception 'invalid_friend_name';
  end if;
  return name;
end $$;

create function public.prepare_friend_invite(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare code uuid;
begin
  update public.profiles
    set friend_name = public.valid_friend_name(p_name),
        friend_invite_code = coalesce(friend_invite_code, gen_random_uuid())
    where id = auth.uid()
    returning friend_invite_code into code;
  if not found then raise exception 'profile_required'; end if;
  return code;
end $$;

create function public.accept_friend_invite(p_code uuid, p_name text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  invitee uuid := auth.uid();
  inviter uuid;
  name text;
  locked_profiles integer;
begin
  if invitee is null then raise exception 'profile_required'; end if;
  select id into inviter from public.profiles where friend_invite_code = p_code;
  if not found then raise exception 'invalid_friend_code'; end if;
  if inviter = invitee then raise exception 'self_friend_invite'; end if;
  name := public.valid_friend_name(p_name);

  -- Reciprocal accepts take the same locks in order. The friendship and credit commit together.
  perform id from public.profiles where id in (inviter, invitee) order by id for update;
  get diagnostics locked_profiles = row_count;
  if locked_profiles <> 2 then raise exception 'profile_required'; end if;

  insert into public.friendships(inviter_id, invited_id) values(inviter, invitee)
    on conflict do nothing;
  if not found then return false; end if;

  update public.profiles set friend_name = name where id = invitee;
  update public.profiles set invite_remaining = invite_remaining + 10 where id = inviter;
  return true;
end $$;

create function public.friend_activity(p_user uuid)
returns table(friend_id uuid, display_name text, target_language text, study_day date, studied_today boolean)
language sql stable set search_path = '' as $$
  with friends(id) as (
    select invited_id from public.friendships where inviter_id = p_user
    union all
    select inviter_id from public.friendships where invited_id = p_user
  )
  select p.id, p.friend_name, p.target_language, d.day,
    exists (
      select 1 from public.daily_progress a where a.user_id = p.id and a.day = d.day and a.practiced > 0
    ) or exists (
      select 1 from public.quota_ledger q where q.user_id = p.id and q.day = d.day
    )
  from friends f
  join public.profiles p on p.id = f.id
  cross join lateral (select (now() at time zone p.timezone)::date as day) d;
$$;

create function public.list_friends()
returns table(friend_id uuid, display_name text, target_language text, longest_streak integer,
  peak_remembered integer, studied_today boolean)
language sql stable security definer set search_path = '' as $$
  select f.friend_id, f.display_name, f.target_language, coalesce(s.longest, 0),
    coalesce(l.peak_remembered, 0), f.studied_today
  from public.friend_activity(auth.uid()) f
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
  order by f.studied_today desc, f.display_name, f.friend_id;
$$;

create function public.today_active_friends()
returns table(friend_id uuid, display_name text, active_total integer)
language sql stable security definer set search_path = '' as $$
  select f.friend_id, f.display_name, count(*) over ()::integer
  from public.friend_activity(auth.uid()) f
  where f.studied_today
  order by f.display_name, f.friend_id
  limit 3;
$$;

revoke execute on function public.valid_friend_name(text), public.friend_activity(uuid) from public, anon, authenticated;
revoke execute on function public.prepare_friend_invite(text), public.accept_friend_invite(uuid,text),
  public.list_friends(), public.today_active_friends() from public, anon;
grant execute on function public.prepare_friend_invite(text), public.accept_friend_invite(uuid,text),
  public.list_friends(), public.today_active_friends() to authenticated;

alter table public.quota_ledger drop constraint quota_ledger_bucket_check;
alter table public.quota_ledger add constraint quota_ledger_bucket_check check (bucket in ('daily', 'signup', 'invite'));

create function public.registration_balance(p_user uuid, p_day date)
returns table(day date, daily_limit integer, registered integer, tiers jsonb,
  daily_remaining integer, signup_remaining integer, invite_remaining integer)
language sql stable set search_path = '' as $$
  select q.*, greatest(0, q.daily_limit - (
    select count(*)::integer from public.quota_ledger u
    where u.user_id = p.id and u.day = p_day and u.bucket = 'daily'
  )), p.signup_remaining, p.invite_remaining
  from public.profiles p
  cross join lateral public.registration_quota(p.id, p_day) q
  where p.id = p_user;
$$;

drop function public.today_registration_status();
create function public.today_registration_status()
returns table(day date, daily_limit integer, registered integer, tiers jsonb,
  daily_remaining integer, signup_remaining integer, invite_remaining integer)
language sql stable security definer set search_path = '' as $$
  select q.* from public.profiles p
  cross join lateral public.registration_balance(p.id, (now() at time zone p.timezone)::date) q
  where p.id = auth.uid();
$$;

create or replace function public.allow_translation(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare zone text; today date;
begin
  select timezone into zone from public.profiles where id = p_user for update;
  if not found then return false; end if;
  today := (now() at time zone zone)::date;
  if exists (
    select 1 from public.registration_balance(p_user, today) q
    where q.daily_remaining = 0 and q.signup_remaining = 0 and q.invite_remaining = 0
  ) then raise exception 'quota_exhausted'; end if;
  delete from public.api_requests where user_id = p_user and created_at < now() - interval '1 minute';
  delete from public.translation_previews where user_id = p_user and expires_at < now();
  if (select count(*) from public.api_requests where user_id = p_user) >= 10 then return false; end if;
  insert into public.api_requests(user_id) values(p_user);
  return true;
end $$;

create or replace function public.save_card(p_preview uuid, p_request uuid, p_answer_index integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; v public.translation_previews; selected_answer text; existing uuid; phrase uuid; result uuid; today date; bucket text;
begin
  select * into strict p from public.profiles where id = auth.uid() for update;
  select card_id into existing from public.quota_ledger where request_id = p_request and user_id = p.id;
  if found then return existing; end if;
  select * into strict v from public.translation_previews where id = p_preview and user_id = p.id and expires_at > now() for update;
  if v.target_language <> p.target_language then raise exception 'language_changed'; end if;
  selected_answer := case when p_answer_index = 0 then v.answer else v.alternatives[p_answer_index] end;
  if selected_answer is null then raise exception 'invalid_translation_choice'; end if;
  select c.id into existing from public.card_variants c join public.phrases s on s.id = c.phrase_id
    where c.user_id = p.id and c.target_language = p.target_language and c.answer = selected_answer and s.source = v.source limit 1;
  if existing is not null then return existing; end if;

  today := (now() at time zone p.timezone)::date;
  select case when q.daily_remaining > 0 then 'daily'
    when q.signup_remaining > 0 then 'signup'
    when q.invite_remaining > 0 then 'invite'
  end into bucket from public.registration_balance(p.id, today) q;
  if bucket is null then raise exception 'quota_exhausted'; end if;
  if bucket = 'signup' then
    update public.profiles set signup_remaining = signup_remaining - 1 where id = p.id;
  elsif bucket = 'invite' then
    update public.profiles set invite_remaining = invite_remaining - 1 where id = p.id;
  end if;

  insert into public.phrases(user_id, source) values(p.id, v.source) returning id into phrase;
  insert into public.card_variants(phrase_id, user_id, target_language, answer, created_day)
    values(phrase, p.id, p.target_language, selected_answer, today) returning id into result;
  insert into public.quota_ledger(request_id, user_id, card_id, day, bucket)
    values(p_request, p.id, result, today, bucket);
  delete from public.translation_previews where id = v.id;
  return result;
end $$;

revoke execute on function public.registration_balance(uuid,date) from public, anon, authenticated;
revoke execute on function public.today_registration_status() from public, anon;
grant execute on function public.today_registration_status() to authenticated;

commit;
