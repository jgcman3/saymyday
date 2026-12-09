alter table public.translation_previews
  add column alternatives text[] not null default '{}',
  add constraint translation_previews_at_most_two_alternatives check (cardinality(alternatives) <= 2);

create function public.save_card(p_preview uuid, p_request uuid, p_answer_index integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; v public.translation_previews; selected_answer text; existing uuid; phrase uuid; result uuid; today date; used int; bucket text;
begin
  select * into strict p from public.profiles where id=auth.uid() for update;
  select card_id into existing from public.quota_ledger where request_id=p_request and user_id=p.id;
  if found then return existing; end if;
  select * into strict v from public.translation_previews where id=p_preview and user_id=p.id and expires_at>now() for update;
  if v.target_language<>p.target_language then raise exception 'language_changed'; end if;
  selected_answer := case when p_answer_index=0 then v.answer else v.alternatives[p_answer_index] end;
  if selected_answer is null then raise exception 'invalid_translation_choice'; end if;
  select c.id into existing from public.card_variants c join public.phrases s on s.id=c.phrase_id
    where c.user_id=p.id and c.target_language=p.target_language and c.answer=selected_answer and s.source=v.source limit 1;
  if existing is not null then return existing; end if;
  today := (now() at time zone p.timezone)::date;
  if p.signup_remaining>0 then
    bucket := 'signup';
    update public.profiles set signup_remaining=signup_remaining-1,
      exhausted_day=case when signup_remaining=1 then today else exhausted_day end where id=p.id;
  else
    select count(*) into used from public.quota_ledger where user_id=p.id and day=today and quota_ledger.bucket='daily';
    if p.exhausted_day is null or today<=p.exhausted_day or used>=10 then raise exception 'quota_exhausted'; end if;
    bucket := 'daily';
  end if;
  insert into public.phrases(user_id,source) values(p.id,v.source) returning id into phrase;
  insert into public.card_variants(phrase_id,user_id,target_language,answer,created_day)
    values(phrase,p.id,p.target_language,selected_answer,today) returning id into result;
  insert into public.quota_ledger(request_id,user_id,card_id,day,bucket) values(p_request,p.id,result,today,bucket);
  delete from public.translation_previews where id=v.id;
  return result;
end $$;

create or replace function public.save_card(p_preview uuid, p_request uuid) returns uuid
language sql security definer set search_path = '' as $$
  select public.save_card(p_preview,p_request,0);
$$;

revoke execute on function public.save_card(uuid,uuid,integer) from public,anon;
grant execute on function public.save_card(uuid,uuid,integer) to authenticated;
