begin;

alter table public.profiles add column reviews_settled_through date;
lock table public.study_events in share row exclusive mode;
create index study_by_user_day on public.study_events(user_id,day,card_id,created_at desc,id desc);

-- Keep first-attempt learning statistics independent of the final assessment for the schedule.
create or replace function public.aggregate_study(e public.study_events) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.card_variants; recalled boolean;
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
end $$;

-- The caller locks the profile before deciding which days have ended.
create function public.settle_card_reviews_through(p_user uuid, p_through date) returns void
language plpgsql set search_path = '' as $$
declare settled date; review_day date; final_attempt record;
begin
  select coalesce(reviews_settled_through,'-infinity'::date) into strict settled from public.profiles where id=p_user;
  if settled>=p_through then return; end if;

  for review_day in
    select distinct day from public.study_events where user_id=p_user and day>settled and day<=p_through order by day
  loop
    for final_attempt in
      select distinct on (e.card_id) c as card,e as event,e.success and not e.exposed as recalled
      from public.study_events e join public.card_variants c on c.id=e.card_id
      where e.user_id=p_user and e.day=review_day
      order by e.card_id,e.created_at desc,e.id desc
    loop
      perform public.advance_card_memory(final_attempt.card,final_attempt.event,final_attempt.recalled);
    end loop;

    -- Count remembered sentences after all sentences for the same day have been settled.
    insert into public.language_progress(user_id,target_language,peak_remembered)
      select p_user,target_language,count(*)::int from public.card_memory where user_id=p_user and remembered group by target_language
      on conflict(user_id,target_language) do update set peak_remembered=greatest(public.language_progress.peak_remembered,excluded.peak_remembered);
  end loop;

  update public.profiles set reviews_settled_through=p_through where id=p_user;
end $$;

revoke execute on function public.settle_card_reviews_through(uuid,date) from public,anon,authenticated;

create function public.settle_card_reviews() returns int
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  select * into strict p from public.profiles where id=auth.uid() for update;
  perform public.settle_card_reviews_through(p.id,(clock_timestamp() at time zone p.timezone)::date-1);
  return coalesce((select peak_remembered from public.language_progress where user_id=p.id and target_language=p.target_language),0);
end $$;

revoke execute on function public.settle_card_reviews() from public,anon;
grant execute on function public.settle_card_reviews() to authenticated;

-- Use the clock after taking the same lock so a waiting attempt cannot land on a settled day.
create or replace function public.record_study(p_card uuid, p_event uuid, p_success boolean, p_spoken boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; today date;
begin
  select * into strict p from public.profiles where id=auth.uid() for update;
  if exists(select 1 from public.study_events where id=p_event and user_id=p.id and card_id=p_card and success=p_success) then return; end if;
  if not exists(select 1 from public.card_variants where id=p_card and user_id=p.id and target_language=p.target_language) then raise exception 'card_not_found'; end if;
  today := (clock_timestamp() at time zone p.timezone)::date;
  insert into public.study_events(id,user_id,card_id,day,success,exposed,spoken)
    values(p_event,p.id,p_card,today,p_success,
      exists(select 1 from public.answer_exposures where card_id=p_card and day=today),p_spoken);
end $$;

create or replace function public.reset_card_review(p_card uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; today date; restart_day date;
begin
  select * into strict p from public.profiles where id=auth.uid() for update;
  if not exists(select 1 from public.card_variants where id=p_card and user_id=p.id and target_language=p.target_language) then
    raise exception 'card_not_found';
  end if;
  today := (clock_timestamp() at time zone p.timezone)::date;
  perform public.settle_card_reviews_through(p.id,today-1);
  if not exists(select 1 from public.card_memory where card_id=p_card and remembered) then return; end if;

  restart_day := today+case when exists(select 1 from public.card_practice_days where card_id=p_card and day=today) then 1 else 0 end;
  update public.card_variants set review_restart_day=restart_day where id=p_card;
  update public.card_memory set success_days='{}',remembered=false,due_day=restart_day where card_id=p_card;
end $$;

create or replace function public.delete_cards(p_request uuid, p_card uuid, p_all boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare owner public.profiles; previous public.card_deletions; removed int;
begin
  if p_request is null or p_all is null or (p_all and p_card is not null) or (not p_all and p_card is null) then raise exception 'invalid_request'; end if;
  select * into strict owner from public.profiles where id=auth.uid() for update;
  select * into previous from public.card_deletions where user_id=owner.id and request_id=p_request;
  if found then
    if previous.delete_all<>p_all or previous.card_id is distinct from p_card then raise exception 'invalid_request'; end if;
    return previous.deleted_count;
  end if;

  perform public.settle_card_reviews_through(owner.id,(clock_timestamp() at time zone owner.timezone)::date-1);
  delete from public.phrases p where p.user_id=owner.id and (p_all or exists (
    select 1 from public.card_variants c where c.phrase_id=p.id and c.user_id=owner.id and c.id=p_card));
  get diagnostics removed = row_count;
  insert into public.card_deletions values(owner.id,p_request,p_card,p_all,removed);
  return removed;
end $$;

-- Rebuild current stages from completed days and retain any previously attained goal.
update public.card_memory m set success_days='{}',remembered=false,due_day=coalesce(c.review_restart_day,c.created_day)
  from public.card_variants c where m.card_id=c.id;
do $$
declare p public.profiles;
begin
  for p in select * from public.profiles loop
    perform public.settle_card_reviews_through(p.id,(now() at time zone p.timezone)::date-1);
  end loop;
end $$;

commit;
