begin;

create table public.daily_expressions (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  topic text not null check (btrim(topic) <> ''),
  ko text not null check (length(btrim(ko)) between 1 and 500),
  en text not null check (length(btrim(en)) between 1 and 500),
  ja text not null check (length(btrim(ja)) between 1 and 500),
  zh text not null check (length(btrim(zh)) between 1 and 500),
  ar text not null check (length(btrim(ar)) between 1 and 500),
  active boolean not null default true
);

-- Keep only the latest offer. The IDs allow the same choices to be opened again on that day.
create table public.daily_expression_offers (
  user_id uuid primary key references public.profiles on delete cascade,
  day date not null,
  expression_ids bigint[] not null check (cardinality(expression_ids) <= 10)
);

create table public.daily_expression_saves (
  user_id uuid not null references public.profiles on delete cascade,
  expression_id bigint not null references public.daily_expressions,
  card_id uuid unique references public.card_variants on delete set null,
  primary key (user_id, expression_id)
);

create table public.daily_expression_audio (
  cache_key text primary key check (cache_key ~ '^[0-9a-f]{64}$'),
  object_path text,
  lease_id uuid not null,
  lease_until timestamptz not null default now() + interval '60 seconds',
  play_requests bigint not null default 0
);

alter table public.daily_expressions enable row level security;
alter table public.daily_expression_offers enable row level security;
alter table public.daily_expression_saves enable row level security;
alter table public.daily_expression_audio enable row level security;
revoke all on public.daily_expressions, public.daily_expression_offers, public.daily_expression_saves,
  public.daily_expression_audio from public, anon, authenticated;
grant select (card_id) on public.daily_expression_saves to authenticated;
create policy own_daily_expression_audio_link on public.daily_expression_saves for select to authenticated
  using (user_id = (select auth.uid()));
grant select, update, delete on public.daily_expression_audio to service_role;

create index phrases_by_user_source on public.phrases(user_id, source);

-- Record the free registration for learning goals and reminders, independently of the paid/earned balance.
alter table public.quota_ledger drop constraint quota_ledger_bucket_check;
alter table public.quota_ledger add constraint quota_ledger_bucket_check
  check (bucket in ('daily', 'signup', 'invite', 'daily_expression'));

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
    (select count(*)::integer from public.quota_ledger q
      where q.user_id = p_user and q.day = p_day and q.bucket <> 'daily_expression'),
    jsonb_agg(t order by t.streak_days)
  from tiers t;
$$;

create function public.daily_expression_text(p_expression public.daily_expressions, p_language text) returns text
language sql immutable set search_path = '' as $$
  select case p_language when 'ko' then p_expression.ko when 'en' then p_expression.en
    when 'ja' then p_expression.ja when 'zh' then p_expression.zh when 'ar' then p_expression.ar end;
$$;

create function public.daily_expression_has_card(p_profile public.profiles, p_source text, p_answer text) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.phrases s join public.card_variants c on c.phrase_id = s.id and c.user_id = s.user_id
    where s.user_id = p_profile.id and s.source = p_source and c.target_language = p_profile.target_language and c.answer = p_answer
  );
$$;

create function public.daily_expression_offer_state(
  p_profile public.profiles, p_day date, p_ids bigint[], p_first_view boolean
) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'day', p_day, 'targetLanguage', p_profile.target_language, 'firstView', p_first_view,
    'expressions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'source', wording.source, 'answer', wording.answer,
        'status', case when s.card_id is not null or public.daily_expression_has_card(p_profile, wording.source, wording.answer) then 'saved'
          when s.expression_id is not null then 'removed' else 'available' end
      ) order by offered.position)
      from unnest(p_ids) with ordinality as offered(id, position)
      join public.daily_expressions e on e.id = offered.id and e.active
      left join public.daily_expression_saves s on s.user_id = p_profile.id and s.expression_id = e.id
      cross join lateral (select public.daily_expression_text(e, p_profile.source_language) as source,
        public.daily_expression_text(e, p_profile.target_language) as answer) wording
    ), '[]'::jsonb)
  );
$$;

create function public.today_expressions() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  learner public.profiles;
  offer public.daily_expression_offers;
  local_date date;
  first_view boolean;
begin
  select * into strict learner from public.profiles
    where id = auth.uid() and account_deletion_requested_at is null for update;
  local_date := (now() at time zone learner.timezone)::date;
  select * into offer from public.daily_expression_offers where user_id = learner.id;
  first_view := offer.day is distinct from local_date;
  if first_view then
    with saved_sources as (
      select public.daily_expression_text(e, learner.source_language) as source
      from public.daily_expression_saves s
      join public.daily_expressions e on e.id = s.expression_id
      where s.user_id = learner.id
    )
    select array(select id from (
      select id, row_number() over (partition by topic order by draw) as topic_position, draw
      from (
        select distinct on (wording.source)
          id, topic, random() as draw
        from public.daily_expressions e
        cross join lateral (select public.daily_expression_text(e, learner.source_language) as source,
          public.daily_expression_text(e, learner.target_language) as answer) wording
        where e.active and not exists (select 1 from saved_sources s where s.source = wording.source)
          and not public.daily_expression_has_card(learner, wording.source, wording.answer)
        order by wording.source, id
      ) eligible
    ) ranked order by topic_position, draw limit 10) into offer.expression_ids;
    insert into public.daily_expression_offers(user_id, day, expression_ids)
      values (learner.id, local_date, offer.expression_ids)
      on conflict (user_id) do update set day = excluded.day, expression_ids = excluded.expression_ids;
  end if;
  return public.daily_expression_offer_state(learner, local_date, offer.expression_ids, first_view);
end $$;

create function public.save_daily_expressions(p_day date, p_target_language text, p_ids bigint[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  learner public.profiles;
  offer public.daily_expression_offers;
  local_date date;
  pending_ids bigint[];
  chosen_id bigint;
  expression public.daily_expressions;
  source_text text;
  target_text text;
  phrase uuid;
  card uuid;
begin
  if p_ids is null or cardinality(p_ids) not between 1 and 10
    or (select count(distinct id) from unnest(p_ids) chosen(id)) <> cardinality(p_ids)
  then raise exception 'invalid_expression_selection'; end if;

  -- Serialize saves across devices, alongside ordinary registration and card deletion.
  select * into strict learner from public.profiles
    where id = auth.uid() and account_deletion_requested_at is null for update;
  local_date := (now() at time zone learner.timezone)::date;
  select * into offer from public.daily_expression_offers where user_id = learner.id and day = local_date;
  if p_day is distinct from local_date or p_target_language is distinct from learner.target_language
    or offer.day is null or not (p_ids <@ offer.expression_ids)
  then raise exception 'daily_expressions_changed'; end if;

  select array(select id from unnest(p_ids) chosen(id) where not exists (
    select 1 from public.daily_expression_saves s where s.user_id = learner.id and s.expression_id = chosen.id
  )) into pending_ids;
  foreach chosen_id in array pending_ids loop
    select * into expression from public.daily_expressions where id = chosen_id and active for share;
    if not found then raise exception 'daily_expressions_changed'; end if;
    source_text := public.daily_expression_text(expression, learner.source_language);
    target_text := public.daily_expression_text(expression, learner.target_language);
    if public.daily_expression_has_card(learner, source_text, target_text) then continue; end if;
    insert into public.phrases(user_id, source) values (learner.id, source_text) returning id into phrase;
    insert into public.card_variants(phrase_id, user_id, target_language, answer, created_day)
      values (phrase, learner.id, learner.target_language, target_text, local_date)
      returning id into card;
    insert into public.daily_expression_saves(user_id, expression_id, card_id) values (learner.id, expression.id, card);
    insert into public.quota_ledger(request_id, user_id, card_id, day, bucket)
      values (gen_random_uuid(), learner.id, card, local_date, 'daily_expression');
  end loop;
  return public.daily_expression_offer_state(learner, local_date, offer.expression_ids, false);
end $$;

create function public.claim_daily_expression_audio(p_key text, p_lease uuid) returns public.daily_expression_audio
language plpgsql security definer set search_path = '' as $$
declare result public.daily_expression_audio;
begin
  insert into public.daily_expression_audio(cache_key, lease_id) values (p_key, p_lease) on conflict do nothing;
  select * into strict result from public.daily_expression_audio where cache_key = p_key for update;
  if result.object_path is not null then
    update public.daily_expression_audio set play_requests = play_requests + 1 where cache_key = p_key returning * into result;
  elsif result.lease_until <= now() then
    update public.daily_expression_audio set lease_id = p_lease, lease_until = now() + interval '60 seconds'
      where cache_key = p_key returning * into result;
  end if;
  return result;
end $$;

revoke execute on function public.daily_expression_text(public.daily_expressions, text),
  public.daily_expression_has_card(public.profiles, text, text),
  public.daily_expression_offer_state(public.profiles, date, bigint[], boolean),
  public.claim_daily_expression_audio(text, uuid) from public, anon, authenticated;
revoke execute on function public.today_expressions(), public.save_daily_expressions(date, text, bigint[]) from public, anon;
grant execute on function public.today_expressions(), public.save_daily_expressions(date, text, bigint[]) to authenticated;
grant execute on function public.claim_daily_expression_audio(text, uuid) to service_role;

commit;
