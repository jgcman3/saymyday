begin;
lock table public.study_events in share row exclusive mode;

alter table public.daily_progress add column succeeded int not null default 0 check (succeeded between 0 and practiced);
alter table public.card_practice_days add column succeeded boolean not null default false;

-- Keep daily successes already counted for sentences whose details were deleted.
update public.daily_progress set succeeded=first_success;

with attempts as (
  select card_id,user_id,day,success,exposed,
    row_number() over (partition by card_id,day order by created_at,id)=1 as first_attempt
  from public.study_events
), successful_days as (
  select a.card_id,a.user_id,a.day,
    bool_or(a.first_attempt and a.success and not a.exposed and a.day>c.created_day) as counted_first_success
  from attempts a join public.card_variants c on c.id=a.card_id
  group by a.card_id,a.user_id,a.day
  having bool_or(a.success)
), marked as (
  update public.card_practice_days p set succeeded=true
    from successful_days s where p.card_id=s.card_id and p.day=s.day
    returning s.user_id,s.day,s.counted_first_success
), additional_successes as (
  select user_id,day,count(*)::int as total
  from marked where not counted_first_success group by user_id,day
)
update public.daily_progress p set succeeded=p.succeeded+s.total
  from additional_successes s where p.user_id=s.user_id and p.day=s.day;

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
