begin;

alter table public.translation_previews add column choice_usage jsonb
  check (jsonb_typeof(choice_usage) = 'array' and jsonb_array_length(choice_usage) <= 3);
alter table public.card_variants add column answer_usage jsonb
  check (jsonb_typeof(answer_usage) = 'object');

create or replace function public.save_card(p_preview uuid, p_request uuid, p_answer_index integer, p_edited_answer text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; v public.translation_previews; selected_answer text; selected_usage jsonb; existing uuid; phrase uuid; result uuid; today date; bucket text;
begin
  select * into strict p from public.profiles where id = auth.uid() for update;
  select card_id into existing from public.quota_ledger where request_id = p_request and user_id = p.id;
  if found then return existing; end if;
  select * into strict v from public.translation_previews where id = p_preview and user_id = p.id and expires_at > now() for update;
  if v.target_language <> p.target_language then raise exception 'language_changed'; end if;
  selected_answer := case when p_answer_index = 0 then v.answer else v.alternatives[p_answer_index] end;
  if selected_answer is null then raise exception 'invalid_translation_choice'; end if;
  -- The JSON array is zero-based, like the selection sent by the app.
  selected_usage := v.choice_usage -> p_answer_index;
  if p_edited_answer is not null then
    p_edited_answer := regexp_replace(p_edited_answer, '^[[:space:]]+|[[:space:]]+$', '', 'g');
    if p_edited_answer <> selected_answer then selected_usage := null; end if;
    selected_answer := p_edited_answer;
    if length(selected_answer) not between 1 and 500 then raise exception 'invalid_edited_answer'; end if;
  end if;

  select c.id into existing from public.card_variants c join public.phrases s on s.id = c.phrase_id
    where c.user_id = p.id and c.target_language = p.target_language and c.answer = selected_answer and s.source = v.source limit 1;
  if existing is not null then return existing; end if;

  today := (now() at time zone p.timezone)::date;
  select case when q.daily_remaining > 0 then 'daily'
    when q.signup_remaining > 0 then 'signup'
    when q.invite_remaining > 0 then 'invite'
  end into bucket from public.registration_balance(p.id, today) q;
  if bucket is null then raise exception 'quota_exhausted'; end if;
  if bucket = 'signup' then
    update public.profiles set signup_remaining = signup_remaining - 1 where id = p.id;
  elsif bucket = 'invite' then
    update public.profiles set invite_remaining = invite_remaining - 1 where id = p.id;
  end if;

  insert into public.phrases(user_id, source) values(p.id, v.source) returning id into phrase;
  insert into public.card_variants(phrase_id, user_id, target_language, answer, answer_usage, created_day)
    values(phrase, p.id, p.target_language, selected_answer, selected_usage, today) returning id into result;
  insert into public.quota_ledger(request_id, user_id, card_id, day, bucket)
    values(p_request, p.id, result, today, bucket);
  delete from public.translation_previews where id = v.id;
  return result;
end $$;

commit;
