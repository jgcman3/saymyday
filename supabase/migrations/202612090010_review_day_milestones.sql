begin;

alter table public.card_variants add column review_restart_day date;
lock table public.study_events in share row exclusive mode;

-- Keep the schedule in sync with projectStudy in packages/domain/index.ts.
create or replace function public.advance_card_memory(c public.card_variants, e public.study_events, eligible boolean) returns void
language plpgsql set search_path = '' as $$
declare
  gaps constant int[] := array[2,4,7];
  days date[];
  due date;
begin
  if e.day<c.review_restart_day then return; end if;

  insert into public.card_memory(card_id,user_id,target_language,due_day)
    values(c.id,c.user_id,c.target_language,coalesce(c.review_restart_day,c.created_day)) on conflict do nothing;
  select success_days,due_day into strict days,due from public.card_memory where card_id=c.id for update;

  if not e.success then
    days := '{}';
    due := e.day+1;
  elsif eligible and e.day>=due then
    days := array_append(days,e.day);
    due := e.day+gaps[cardinality(days)];
  else
    return;
  end if;

  update public.card_memory set success_days=days,due_day=due,remembered=(due is null) where card_id=c.id;
end $$;

-- Recalculate existing schedules from saved attempts without writing new study events.
update public.card_memory m set success_days='{}',remembered=false,due_day=c.created_day
  from public.card_variants c where m.card_id=c.id;
do $$
declare replay record;
begin
  for replay in
    select c as card, e as event,
      row_number() over (partition by e.card_id,e.day order by e.created_at,e.id)=1
        and e.success and not e.exposed as recalled
    from public.study_events e join public.card_variants c on c.id=e.card_id
    order by e.created_at,e.id
  loop
    perform public.advance_card_memory(replay.card,replay.event,replay.recalled);
  end loop;
end $$;

insert into public.language_progress(user_id,target_language,peak_remembered)
  select user_id,target_language,count(*)::int from public.card_memory where remembered group by user_id,target_language
  on conflict(user_id,target_language) do update set peak_remembered=greatest(public.language_progress.peak_remembered,excluded.peak_remembered);

create function public.reset_card_review(p_card uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; today date; restart_day date;
begin
  select * into strict p from public.profiles where id=auth.uid() for update;
  if not exists(select 1 from public.card_variants where id=p_card and user_id=p.id and target_language=p.target_language) then
    raise exception 'card_not_found';
  end if;
  if not exists(select 1 from public.card_memory where card_id=p_card and remembered) then return; end if;

  today := (now() at time zone p.timezone)::date;
  -- A sentence already reviewed today resumes after that day's first attempt.
  restart_day := today+case when exists(select 1 from public.card_practice_days where card_id=p_card and day=today) then 1 else 0 end;
  update public.card_variants set review_restart_day=restart_day where id=p_card;
  update public.card_memory set success_days='{}',remembered=false,due_day=restart_day where card_id=p_card;
end $$;

revoke execute on function public.reset_card_review(uuid) from public,anon;
grant execute on function public.reset_card_review(uuid) to authenticated;

commit;
