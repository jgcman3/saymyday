begin;

lock table public.profiles in exclusive mode;
lock table public.study_events in share row exclusive mode;

-- Track days practiced for streaks. Preserve the retired aggregates for existing records.
create or replace function public.aggregate_study(e public.study_events) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.card_practice_days(card_id,day) values(e.card_id,e.day) on conflict do nothing;
  if found then
    insert into public.daily_progress(user_id,day,practiced) values(e.user_id,e.day,1)
      on conflict(user_id,day) do update set practiced=public.daily_progress.practiced+1;
  end if;
end $$;

create or replace function public.settle_card_reviews_through(p_user uuid, p_through date) returns void
language plpgsql set search_path = '' as $$
declare settled date; review_day date; final_attempt record;
begin
  select coalesce(reviews_settled_through,'-infinity'::date) into strict settled from public.profiles where id=p_user;
  if settled>=p_through then return; end if;

  for review_day in
    select distinct day from public.study_events where user_id=p_user and day>settled and day<=p_through order by day
  loop
    for final_attempt in
      select distinct on (e.card_id) c as card,e as event
      from public.study_events e join public.card_variants c on c.id=e.card_id
      where e.user_id=p_user and e.day=review_day
      order by e.card_id,e.created_at desc,e.id desc
    loop
      -- Both self-assessments and speech results count after revealing the answer.
      perform public.advance_card_memory(final_attempt.card,final_attempt.event,true);
    end loop;

    insert into public.language_progress(user_id,target_language,peak_remembered)
      select p_user,target_language,count(*)::int from public.card_memory where user_id=p_user and remembered group by target_language
      on conflict(user_id,target_language) do update set peak_remembered=greatest(public.language_progress.peak_remembered,excluded.peak_remembered);
  end loop;

  update public.profiles set reviews_settled_through=p_through where id=p_user;
end $$;

-- Rebuild current stages with the new rule while retaining saved attempts and goal history.
update public.card_memory m set success_days='{}',remembered=false,due_day=coalesce(c.review_restart_day,c.created_day)
  from public.card_variants c where m.card_id=c.id;
update public.profiles set reviews_settled_through=null where reviews_settled_through is not null;
do $$
declare p record;
begin
  for p in select id,timezone from public.profiles loop
    perform public.settle_card_reviews_through(p.id,(now() at time zone p.timezone)::date-1);
  end loop;
end $$;

commit;
