begin;
-- Keep backfill and trigger installation atomic against live evaluation writes.
lock table public.study_events in share row exclusive mode;
create table public.daily_progress (
  user_id uuid not null references public.profiles on delete cascade,
  day date not null,
  practiced int not null default 0,
  first_success int not null default 0,
  primary key(user_id,day)
);
create table public.language_progress (
  user_id uuid not null references public.profiles on delete cascade,
  target_language text not null,
  peak_remembered int not null default 0,
  primary key(user_id,target_language)
);
create table public.card_practice_days (
  card_id uuid not null references public.card_variants on delete cascade,
  day date not null,
  primary key(card_id,day)
);
create table public.card_memory (
  card_id uuid primary key references public.card_variants on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  target_language text not null,
  success_days date[] not null default '{}',
  remembered boolean not null default false
);
alter table public.daily_progress enable row level security;
alter table public.language_progress enable row level security;
alter table public.card_practice_days enable row level security;
alter table public.card_memory enable row level security;
revoke all on public.daily_progress, public.language_progress, public.card_practice_days, public.card_memory from anon,authenticated;
grant select on public.daily_progress, public.language_progress to authenticated;
create policy own_daily_progress on public.daily_progress for select to authenticated using(user_id=(select auth.uid()));
create policy own_language_progress on public.language_progress for select to authenticated using(user_id=(select auth.uid()));

create function public.aggregate_study(e public.study_events) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.card_variants; first_attempt boolean; eligible boolean; days date[]; total int;
begin
  select * into strict c from public.card_variants where id=e.card_id;
  insert into public.card_practice_days values(e.card_id,e.day) on conflict do nothing;
  first_attempt := found;
  eligible := first_attempt and e.success and not e.exposed and e.day>c.created_day;
  if first_attempt then
    insert into public.daily_progress(user_id,day,practiced,first_success) values(e.user_id,e.day,1,case when eligible then 1 else 0 end)
      on conflict(user_id,day) do update set practiced=public.daily_progress.practiced+1,first_success=public.daily_progress.first_success+excluded.first_success;
  end if;
  insert into public.card_memory(card_id,user_id,target_language) values(c.id,c.user_id,c.target_language) on conflict do nothing;
  select success_days into days from public.card_memory where card_id=c.id for update;
  if not e.success then days := '{}';
  elsif eligible then days := array_append(days,e.day); end if;
  update public.card_memory set success_days=days,
    remembered=coalesce(cardinality(days)>=3 and days[cardinality(days)]>=days[1]+7,false) where card_id=c.id;
  select count(*) into total from public.card_memory where user_id=c.user_id and target_language=c.target_language and remembered;
  insert into public.language_progress values(c.user_id,c.target_language,total)
    on conflict(user_id,target_language) do update set peak_remembered=greatest(public.language_progress.peak_remembered,excluded.peak_remembered);
end $$;
create function public.track_study_progress() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform public.aggregate_study(new); return new; end $$;
revoke execute on function public.aggregate_study(public.study_events), public.track_study_progress() from public,anon,authenticated;
do $$ declare e public.study_events; begin
  for e in select * from public.study_events order by created_at,id loop perform public.aggregate_study(e); end loop;
end $$;
create trigger study_progress after insert on public.study_events for each row execute function public.track_study_progress();

commit;
