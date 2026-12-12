begin;

alter table public.card_memory drop constraint card_memory_due_day;

-- The client projects the same schedule in packages/domain/index.ts.
create or replace function public.advance_card_memory(c public.card_variants, e public.study_events, eligible boolean) returns void
language plpgsql set search_path = '' as $$
declare
  remembered_interval constant int := 45;
  gaps constant int[] := array[2,4,7,remembered_interval];
  days date[];
  due date;
begin
  if e.day < c.review_restart_day then return; end if;

  insert into public.card_memory(card_id,user_id,target_language,due_day)
    values(c.id,c.user_id,c.target_language,coalesce(c.review_restart_day,c.created_day)) on conflict do nothing;
  select success_days,due_day into strict days,due from public.card_memory where card_id=c.id for update;

  if cardinality(days) = 4 then
    if e.day < due then return; end if;
    due := days[4] + ((e.day - days[4]) / remembered_interval + 1) * remembered_interval;
  elsif not e.success then
    days := '{}';
    due := e.day + 1;
  elsif e.day < due then
    return;
  elsif eligible then
    days := array_append(days,e.day);
    due := e.day + gaps[cardinality(days)];
  else
    due := e.day + 1;
  end if;

  update public.card_memory set success_days=days,due_day=due,remembered=(cardinality(days) = 4) where card_id=c.id;
end $$;

alter table public.card_memory alter column due_day set not null;
alter table public.card_memory add constraint card_memory_mastery check (remembered = (cardinality(success_days) = 4));

commit;
