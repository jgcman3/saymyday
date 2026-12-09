begin;
lock table public.study_events in share row exclusive mode;

-- Repair the mistaken successes whose first assessments are still available.
with first_attempts as (
  select distinct on (card_id,day) card_id,user_id,day,success,exposed
  from public.study_events
  order by card_id,day,created_at,id
), corrected as (
  update public.card_practice_days p set succeeded=false
    from first_attempts f
    where p.card_id=f.card_id and p.day=f.day and p.succeeded and f.success and f.exposed
    returning f.user_id,f.day
), adjustments as (
  select user_id,day,count(*)::int as total from corrected group by user_id,day
)
update public.daily_progress p set succeeded=p.succeeded-a.total
  from adjustments a where p.user_id=a.user_id and p.day=a.day;

create or replace function public.aggregate_study(e public.study_events) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.card_variants; recalled boolean; total int;
begin
  select * into strict c from public.card_variants where id=e.card_id;
  insert into public.card_practice_days(card_id,day,succeeded) values(e.card_id,e.day,e.success and not e.exposed)
    on conflict do nothing returning succeeded into recalled;
  if found then
    insert into public.daily_progress(user_id,day,practiced,first_success,succeeded)
      values(e.user_id,e.day,1,case when recalled and e.day>c.created_day then 1 else 0 end,recalled::int)
      on conflict(user_id,day) do update set practiced=public.daily_progress.practiced+1,
        first_success=public.daily_progress.first_success+excluded.first_success,
        succeeded=public.daily_progress.succeeded+excluded.succeeded;
  end if;

  perform public.advance_card_memory(c,e,coalesce(recalled,false));
  select count(*) into total from public.card_memory where user_id=c.user_id and target_language=c.target_language and remembered;
  insert into public.language_progress values(c.user_id,c.target_language,total)
    on conflict(user_id,target_language) do update set peak_remembered=greatest(public.language_progress.peak_remembered,excluded.peak_remembered);
end $$;

commit;
