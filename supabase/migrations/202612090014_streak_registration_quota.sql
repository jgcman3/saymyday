begin;

create or replace function public.registration_quota(p_user uuid, p_day date)
returns table(day date, daily_limit integer, registered integer, tiers jsonb)
language sql stable set search_path = '' as $$
  with tiers(streak_days, daily_limit) as (
    values (0, 5), (3, 6), (7, 7), (10, 10), (20, 20), (50, 30)
  ), streak_groups as (
    select d.day, d.day - row_number() over (order by d.day)::integer as run
    from public.daily_progress d
    where d.user_id = p_user
      and d.day between p_day - (select max(t.streak_days) from tiers t) and p_day
  ), current_streak as (
    select count(*) as days from streak_groups group by run having max(streak_groups.day) >= p_day - 1
  )
  select p_day,
    max(t.daily_limit) filter (where t.streak_days <= coalesce((select days from current_streak), 0)),
    (select count(*)::integer from public.quota_ledger q where q.user_id = p_user and q.day = p_day),
    jsonb_agg(t order by t.streak_days)
  from tiers t;
$$;

create or replace function public.today_registration_status()
returns table(day date, daily_limit integer, registered integer, tiers jsonb)
language sql stable security definer set search_path = '' as $$
  select q.* from public.profiles p
  cross join lateral public.registration_quota(p.id, (now() at time zone p.timezone)::date) q
  where p.id = auth.uid();
$$;

create or replace function public.allow_translation(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare zone text; today date;
begin
  select timezone into zone from public.profiles where id = p_user for update;
  if not found then return false; end if;
  today := (now() at time zone zone)::date;
  if exists (select 1 from public.registration_quota(p_user, today) q where q.registered >= q.daily_limit) then
    raise exception 'quota_exhausted';
  end if;
  delete from public.api_requests where user_id = p_user and created_at < now() - interval '1 minute';
  delete from public.translation_previews where user_id = p_user and expires_at < now();
  if (select count(*) from public.api_requests where user_id = p_user) >= 10 then return false; end if;
  insert into public.api_requests(user_id) values(p_user);
  return true;
end $$;

create or replace function public.save_card(p_preview uuid, p_request uuid, p_answer_index integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; v public.translation_previews; selected_answer text; existing uuid; phrase uuid; result uuid; today date;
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
  if exists (select 1 from public.registration_quota(p.id, today) q where q.registered >= q.daily_limit) then
    raise exception 'quota_exhausted';
  end if;
  insert into public.phrases(user_id, source) values(p.id, v.source) returning id into phrase;
  insert into public.card_variants(phrase_id, user_id, target_language, answer, created_day)
    values(phrase, p.id, p.target_language, selected_answer, today) returning id into result;
  insert into public.quota_ledger(request_id, user_id, card_id, day, bucket)
    values(p_request, p.id, result, today, 'daily');
  delete from public.translation_previews where id = v.id;
  return result;
end $$;

revoke execute on function public.registration_quota(uuid,date) from public, anon, authenticated;
revoke execute on function public.today_registration_status() from public, anon;
grant execute on function public.today_registration_status() to authenticated;

commit;
