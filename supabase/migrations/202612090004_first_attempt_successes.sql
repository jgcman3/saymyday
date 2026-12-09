begin;
lock table public.study_events in share row exclusive mode;

-- The older first-success ledger retains the known first-attempt successes for deleted sentences.
update public.daily_progress set succeeded=first_success;

with first_attempts as (
  select distinct on (e.card_id,e.day) e.card_id,e.user_id,e.day,e.success,e.exposed,c.created_day
  from public.study_events e join public.card_variants c on c.id=e.card_id
  order by e.card_id,e.day,e.created_at,e.id
), marked as (
  update public.card_practice_days p set succeeded=f.success
    from first_attempts f where p.card_id=f.card_id and p.day=f.day
    returning f.user_id,f.day,f.success,f.exposed,f.created_day
), additional_successes as (
  select user_id,day,count(*)::int as total
  from marked where success and (exposed or day<=created_day) group by user_id,day
)
update public.daily_progress p set succeeded=p.succeeded+s.total
  from additional_successes s where p.user_id=s.user_id and p.day=s.day;

create or replace function public.aggregate_study(e public.study_events) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.card_variants; first_attempt boolean; first_succeeded boolean; recalled boolean; total int;
begin
  select * into strict c from public.card_variants where id=e.card_id;
  insert into public.card_practice_days(card_id,day,succeeded) values(e.card_id,e.day,e.success)
    on conflict do nothing returning succeeded into first_succeeded;
  first_attempt := found;
  recalled := first_attempt and first_succeeded and not e.exposed;
  if first_attempt then
    insert into public.daily_progress(user_id,day,practiced,first_success,succeeded)
      values(e.user_id,e.day,1,case when recalled and e.day>c.created_day then 1 else 0 end,first_succeeded::int)
      on conflict(user_id,day) do update set practiced=public.daily_progress.practiced+1,
        first_success=public.daily_progress.first_success+excluded.first_success,
        succeeded=public.daily_progress.succeeded+excluded.succeeded;
  end if;

  perform public.advance_card_memory(c,e,recalled);
  select count(*) into total from public.card_memory where user_id=c.user_id and target_language=c.target_language and remembered;
  insert into public.language_progress values(c.user_id,c.target_language,total)
    on conflict(user_id,target_language) do update set peak_remembered=greatest(public.language_progress.peak_remembered,excluded.peak_remembered);
end $$;

commit;
