begin;

lock table public.profiles in exclusive mode;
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
  elsif due is null or e.day<due then
    return;
  elsif eligible then
    days := array_append(days,e.day);
    due := e.day+gaps[cardinality(days)];
  else
    due := e.day+1;
  end if;

  update public.card_memory set success_days=days,due_day=due,remembered=(due is null) where card_id=c.id;
end $$;

create or replace function public.settle_card_reviews_through(p_user uuid, p_through date) returns void
language plpgsql set search_path = '' as $$
declare settled date; review_day date; daily_result record;
begin
  select coalesce(reviews_settled_through,'-infinity'::date) into strict settled from public.profiles where id=p_user;
  if settled>=p_through then return; end if;

  for review_day in
    select distinct day from public.study_events where user_id=p_user and day>settled and day<=p_through order by day
  loop
    for daily_result in
      select distinct on (e.card_id) c as card,e as last_attempt,
        first_value(e.success and not e.exposed) over (partition by e.card_id order by e.created_at,e.id) as recalled_first
      from public.study_events e join public.card_variants c on c.id=e.card_id
      where e.user_id=p_user and e.day=review_day
      order by e.card_id,e.created_at desc,e.id desc
    loop
      perform public.advance_card_memory(daily_result.card,daily_result.last_attempt,daily_result.recalled_first);
    end loop;

    insert into public.language_progress(user_id,target_language,peak_remembered)
      select p_user,target_language,count(*)::int from public.card_memory where user_id=p_user and remembered group by target_language
      on conflict(user_id,target_language) do update set peak_remembered=greatest(public.language_progress.peak_remembered,excluded.peak_remembered);
  end loop;

  update public.profiles set reviews_settled_through=p_through where id=p_user;
end $$;

-- Rebuild current stages from recorded attempts while preserving goal history.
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
