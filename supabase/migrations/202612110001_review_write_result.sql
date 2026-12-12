begin;

-- Return the persisted attempt so the client can update its local history in one request.
create function public.record_study_event(p_card uuid, p_event uuid, p_success boolean, p_spoken boolean)
returns table(id uuid, card_id uuid, day date, success boolean, exposed boolean, created_at timestamptz, spoken boolean)
language plpgsql security invoker set search_path = '' as $$
begin
  perform public.record_study(p_card,p_event,p_success,p_spoken);
  return query
    select e.id,e.card_id,e.day,e.success,e.exposed,e.created_at,e.spoken
    from public.study_events e
    where e.id=p_event and e.user_id=(select auth.uid());
end $$;

revoke execute on function public.record_study_event(uuid,uuid,boolean,boolean) from public,anon;
grant execute on function public.record_study_event(uuid,uuid,boolean,boolean) to authenticated;

create index card_variants_by_owner_language_order on public.card_variants(user_id,target_language,created_at desc,id);
create index study_events_by_owner_order on public.study_events(user_id,created_at,id);

commit;
