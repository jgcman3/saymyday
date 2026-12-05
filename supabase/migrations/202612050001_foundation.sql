create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  source_language text not null check (source_language in ('ko','ja','en','ar')),
  target_language text not null check (target_language in ('ko','ja','en')),
  timezone text not null,
  signup_remaining int not null default 30 check (signup_remaining between 0 and 30),
  exhausted_day date,
  created_at timestamptz not null default now(),
  check (source_language <> target_language)
);
create table public.phrases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  source text not null check (length(source) between 1 and 500),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create table public.card_variants (
  id uuid primary key default gen_random_uuid(),
  phrase_id uuid not null,
  user_id uuid not null,
  target_language text not null check (target_language in ('ko','ja','en')),
  answer text not null check (length(answer) between 1 and 500),
  created_day date not null,
  created_at timestamptz not null default now(),
  foreign key (phrase_id, user_id) references public.phrases(id,user_id) on delete cascade,
  unique (phrase_id, target_language),
  unique (id, user_id)
);
create index cards_user_language on public.card_variants(user_id,target_language,created_at desc);
create table public.quota_ledger (
  request_id uuid primary key,
  user_id uuid not null references public.profiles on delete cascade,
  card_id uuid,
  day date not null,
  bucket text not null check (bucket in ('signup','daily')),
  created_at timestamptz not null default now()
);
create index quota_by_day on public.quota_ledger(user_id,day,bucket);
create table public.translation_previews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  source text not null,
  answer text not null,
  target_language text not null,
  expires_at timestamptz not null default now() + interval '15 minutes'
);
create table public.answer_exposures (
  user_id uuid not null,
  card_id uuid not null,
  day date not null,
  primary key (card_id,day),
  foreign key (card_id,user_id) references public.card_variants(id,user_id) on delete cascade
);
create table public.study_events (
  id uuid primary key,
  user_id uuid not null,
  card_id uuid not null,
  day date not null,
  success boolean not null,
  exposed boolean not null,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (card_id,user_id) references public.card_variants(id,user_id) on delete cascade
);
create index study_by_card on public.study_events(user_id,card_id,created_at,id);
create table public.media_assets (
  card_id uuid primary key references public.card_variants on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  object_path text,
  lease_id uuid not null default gen_random_uuid(),
  lease_until timestamptz not null default now() + interval '60 seconds'
);
create table public.api_requests (
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default clock_timestamp()
);
create index api_request_user_time on public.api_requests(user_id,created_at);

alter table public.profiles enable row level security;
alter table public.phrases enable row level security;
alter table public.card_variants enable row level security;
alter table public.quota_ledger enable row level security;
alter table public.translation_previews enable row level security;
alter table public.answer_exposures enable row level security;
alter table public.study_events enable row level security;
alter table public.media_assets enable row level security;
alter table public.api_requests enable row level security;
create policy own_profile on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy own_phrases on public.phrases for select to authenticated using (user_id = (select auth.uid()));
create policy own_cards on public.card_variants for select to authenticated using (user_id = (select auth.uid()));
create policy own_quota on public.quota_ledger for select to authenticated using (user_id = (select auth.uid()));
create policy own_events on public.study_events for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.profiles, public.phrases, public.card_variants, public.quota_ledger, public.translation_previews, public.answer_exposures, public.study_events, public.media_assets, public.api_requests from anon, authenticated;
grant select on public.profiles, public.phrases, public.card_variants, public.quota_ledger, public.study_events to authenticated;

create function public.onboard(p_source text, p_target text, p_timezone text) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare result public.profiles;
begin
  if auth.uid() is null then raise exception 'unauthorized'; end if;
  if not exists (select 1 from pg_timezone_names where name=p_timezone) then raise exception 'invalid_timezone'; end if;
  insert into public.profiles(id,source_language,target_language,timezone)
    values(auth.uid(),p_source,p_target,p_timezone) on conflict(id) do nothing;
  select * into result from public.profiles where id=auth.uid();
  return result;
end $$;

create function public.save_card(p_preview uuid, p_request uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; v public.translation_previews; existing uuid; phrase uuid; result uuid; today date; used int; bucket text;
begin
  select * into strict p from public.profiles where id=auth.uid() for update;
  select card_id into existing from public.quota_ledger where request_id=p_request and user_id=p.id;
  if found then return existing; end if;
  select * into strict v from public.translation_previews where id=p_preview and user_id=p.id and expires_at>now() for update;
  if v.target_language<>p.target_language then raise exception 'language_changed'; end if;
  select c.id into existing from public.card_variants c join public.phrases s on s.id=c.phrase_id
    where c.user_id=p.id and c.target_language=p.target_language and c.answer=v.answer and s.source=v.source limit 1;
  if existing is not null then return existing; end if;
  today := (now() at time zone p.timezone)::date;
  if p.signup_remaining>0 then
    bucket := 'signup';
    update public.profiles set signup_remaining=signup_remaining-1,
      exhausted_day=case when signup_remaining=1 then today else exhausted_day end where id=p.id;
  else
    select count(*) into used from public.quota_ledger where user_id=p.id and day=today and quota_ledger.bucket='daily';
    if p.exhausted_day is null or today<=p.exhausted_day or used>=10 then raise exception 'quota_exhausted'; end if;
    bucket := 'daily';
  end if;
  insert into public.phrases(user_id,source) values(p.id,v.source) returning id into phrase;
  insert into public.card_variants(phrase_id,user_id,target_language,answer,created_day)
    values(phrase,p.id,p.target_language,v.answer,today) returning id into result;
  insert into public.quota_ledger(request_id,user_id,card_id,day,bucket) values(p_request,p.id,result,today,bucket);
  delete from public.translation_previews where id=v.id;
  return result;
end $$;

create function public.expose_answer(p_card uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  select * into strict p from public.profiles where id=auth.uid() for update;
  if not exists(select 1 from public.card_variants where id=p_card and user_id=p.id and target_language=p.target_language) then raise exception 'card_not_found'; end if;
  insert into public.answer_exposures values(p.id,p_card,(now() at time zone p.timezone)::date) on conflict do nothing;
end $$;

create function public.record_study(p_card uuid, p_event uuid, p_success boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; today date;
begin
  select * into strict p from public.profiles where id=auth.uid() for update;
  if exists(select 1 from public.study_events where id=p_event and user_id=p.id and card_id=p_card and success=p_success) then return; end if;
  if not exists(select 1 from public.card_variants where id=p_card and user_id=p.id and target_language=p.target_language) then raise exception 'card_not_found'; end if;
  today := (now() at time zone p.timezone)::date;
  insert into public.study_events(id,user_id,card_id,day,success,exposed)
    values(p_event,p.id,p_card,today,p_success,exists(select 1 from public.answer_exposures where card_id=p_card and day=today));
end $$;

create function public.allow_translation(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.profiles where id=p_user for update;
  if not found then return false; end if;
  delete from public.api_requests where user_id=p_user and created_at<now()-interval '1 minute';
  delete from public.translation_previews where user_id=p_user and expires_at<now();
  if (select count(*) from public.api_requests where user_id=p_user)>=10 then return false; end if;
  insert into public.api_requests(user_id) values(p_user);
  return true;
end $$;

create function public.claim_audio(p_user uuid, p_card uuid, p_lease uuid) returns public.media_assets
language plpgsql security definer set search_path = '' as $$
declare result public.media_assets;
begin
  if not exists(select 1 from public.card_variants where id=p_card and user_id=p_user) then raise exception 'card_not_found'; end if;
  insert into public.media_assets(card_id,user_id,lease_id) values(p_card,p_user,p_lease) on conflict(card_id) do nothing;
  select * into strict result from public.media_assets where card_id=p_card for update;
  if result.object_path is null and result.lease_until<now() then
    update public.media_assets set lease_id=p_lease,lease_until=now()+interval '60 seconds' where card_id=p_card returning * into result;
  end if;
  return result;
end $$;

revoke execute on function public.onboard(text,text,text), public.save_card(uuid,uuid), public.expose_answer(uuid), public.record_study(uuid,uuid,boolean) from public,anon;
grant execute on function public.onboard(text,text,text), public.save_card(uuid,uuid), public.expose_answer(uuid), public.record_study(uuid,uuid,boolean) to authenticated;
revoke execute on function public.allow_translation(uuid), public.claim_audio(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.allow_translation(uuid), public.claim_audio(uuid,uuid,uuid) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('card-audio','card-audio',false,5242880,array['audio/mpeg']) on conflict(id) do nothing;
