begin;
alter table public.daily_progress add column succeeded int not null default 0 check (succeeded between 0 and practiced);
alter table public.card_practice_days add column succeeded boolean not null default false;

create or replace function public.aggregate_study(e public.study_events) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.card_variants; first_attempt boolean; recalled boolean; total int;
begin
  select * into strict c from public.card_variants where id=e.card_id;
  insert into public.card_practice_days(card_id,day,succeeded) values(e.card_id,e.day,e.success) on conflict do nothing;
  first_attempt := found;
  recalled := first_attempt and e.success and not e.exposed;
  if first_attempt then
    insert into public.daily_progress(user_id,day,practiced,first_success,succeeded)
      values(e.user_id,e.day,1,case when recalled and e.day>c.created_day then 1 else 0 end,e.success::int)
      on conflict(user_id,day) do update set practiced=public.daily_progress.practiced+1,
        first_success=public.daily_progress.first_success+excluded.first_success,
        succeeded=public.daily_progress.succeeded+excluded.succeeded;
  elsif e.success then
    update public.card_practice_days set succeeded=true where card_id=e.card_id and day=e.day and not succeeded;
    if found then
      update public.daily_progress set succeeded=succeeded+1 where user_id=e.user_id and day=e.day;
    end if;
  end if;

  perform public.advance_card_memory(c,e,recalled);
  select count(*) into total from public.card_memory where user_id=c.user_id and target_language=c.target_language and remembered;
  insert into public.language_progress values(c.user_id,c.target_language,total)
    on conflict(user_id,target_language) do update set peak_remembered=greatest(public.language_progress.peak_remembered,excluded.peak_remembered);
end $$;

commit;
