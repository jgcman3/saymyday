begin;
lock table public.study_events in share row exclusive mode;

alter table public.card_memory add column due_day date;

-- Keep this transition in sync with projectStudy in packages/domain/index.ts.
create function public.advance_card_memory(c public.card_variants, e public.study_events, eligible boolean) returns void
language plpgsql set search_path = '' as $$
declare
  intervals constant int[] := array[1, 3, 7, 14, 30];
  days date[];
  due date;
begin
  insert into public.card_memory(card_id,user_id,target_language,due_day)
    values(c.id,c.user_id,c.target_language,c.created_day+intervals[1]) on conflict do nothing;
  select success_days,due_day into strict days,due from public.card_memory where card_id=c.id for update;

  if not e.success then
    days := '{}';
    due := e.day+intervals[1];
  elsif eligible and e.day>=due then
    days := array_append(days,e.day);
    -- The interval after the final scheduled success is NULL.
    due := e.day+intervals[cardinality(days)+1];
  else
    return;
  end if;

  update public.card_memory set success_days=days,due_day=due,remembered=(due is null) where card_id=c.id;
end $$;
revoke execute on function public.advance_card_memory(public.card_variants, public.study_events, boolean) from public,anon,authenticated;

-- Rebuild the derived schedule from study events. Daily totals and earned goal peaks live in their existing ledgers.
update public.card_memory m set success_days='{}',remembered=false,due_day=c.created_day+1
  from public.card_variants c where m.card_id=c.id;
do $$
declare replay record;
begin
  for replay in
    select c as card, e as event,
      row_number() over (partition by e.card_id,e.day order by e.created_at,e.id)=1
        and e.success and not e.exposed and e.day>c.created_day as eligible
    from public.study_events e join public.card_variants c on c.id=e.card_id
    order by e.created_at,e.id
  loop
    perform public.advance_card_memory(replay.card,replay.event,replay.eligible);
  end loop;
end $$;
alter table public.card_memory add constraint card_memory_due_day check (remembered = (due_day is null));

create or replace function public.aggregate_study(e public.study_events) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.card_variants; first_attempt boolean; eligible boolean; total int;
begin
  select * into strict c from public.card_variants where id=e.card_id;
  insert into public.card_practice_days values(e.card_id,e.day) on conflict do nothing;
  first_attempt := found;
  eligible := first_attempt and e.success and not e.exposed and e.day>c.created_day;
  if first_attempt then
    insert into public.daily_progress(user_id,day,practiced,first_success) values(e.user_id,e.day,1,case when eligible then 1 else 0 end)
      on conflict(user_id,day) do update set practiced=public.daily_progress.practiced+1,first_success=public.daily_progress.first_success+excluded.first_success;
  end if;

  perform public.advance_card_memory(c,e,eligible);
  select count(*) into total from public.card_memory where user_id=c.user_id and target_language=c.target_language and remembered;
  insert into public.language_progress values(c.user_id,c.target_language,total)
    on conflict(user_id,target_language) do update set peak_remembered=greatest(public.language_progress.peak_remembered,excluded.peak_remembered);
end $$;

commit;
