alter table public.study_events add column spoken boolean not null default false;

create function public.record_study(p_card uuid, p_event uuid, p_success boolean, p_spoken boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; today date;
begin
  select * into strict p from public.profiles where id=auth.uid() for update;
  if exists(select 1 from public.study_events where id=p_event and user_id=p.id and card_id=p_card and success=p_success) then return; end if;
  if not exists(select 1 from public.card_variants where id=p_card and user_id=p.id and target_language=p.target_language) then raise exception 'card_not_found'; end if;
  today := (now() at time zone p.timezone)::date;
  insert into public.study_events(id,user_id,card_id,day,success,exposed,spoken)
    values(p_event,p.id,p_card,today,p_success,
      exists(select 1 from public.answer_exposures where card_id=p_card and day=today),p_spoken);
end $$;

create or replace function public.record_study(p_card uuid, p_event uuid, p_success boolean) returns void
language sql security definer set search_path = '' as $$
  select public.record_study(p_card,p_event,p_success,false);
$$;

revoke execute on function public.record_study(uuid,uuid,boolean,boolean) from public,anon;
grant execute on function public.record_study(uuid,uuid,boolean,boolean) to authenticated;
