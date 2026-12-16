begin;

alter table public.profiles
  drop constraint profiles_source_language_check,
  drop constraint profiles_target_language_check,
  add constraint profiles_source_language_check check (source_language in ('ko', 'ja', 'en', 'ar', 'zh')),
  add constraint profiles_target_language_check check (target_language in ('ko', 'ja', 'en', 'zh'));

alter table public.card_variants
  drop constraint card_variants_target_language_check,
  add constraint card_variants_target_language_check check (target_language in ('ko', 'ja', 'en', 'zh'));

-- Retire all earlier entry points that accept onboarding without an age confirmation.
drop function if exists public.onboard(text,text,text), public.onboard(text,text,text,text),
  public.onboard(text,text,text,text,text);
drop function public.onboard(text,text,text,text,text,uuid);
create function public.onboard(p_source text, p_target text, p_timezone text, p_name text,
  p_age_confirmed boolean, p_signup_source text default null, p_invite_code uuid default null)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  invitee uuid := auth.uid();
  inviter uuid;
  result public.profiles;
begin
  if invitee is null then raise exception 'unauthorized'; end if;
  if p_age_confirmed is not true then raise exception 'age_confirmation_required'; end if;
  if not exists (select 1 from pg_timezone_names where name = p_timezone) then raise exception 'invalid_timezone'; end if;
  select * into result from public.profiles where id = invitee;
  if found then return result; end if;

  if p_invite_code is not null then
    select id into inviter from public.profiles
    where friend_invite_code = p_invite_code and account_deletion_requested_at is null
    for key share;
    if not found then raise exception 'invalid_friend_code'; end if;
    if inviter = invitee then raise exception 'self_friend_invite'; end if;
  end if;

  insert into public.profiles(id, source_language, target_language, timezone, friend_name,
    signup_source, signup_inviter_id, starter_step)
  values(invitee, p_source, p_target, p_timezone, public.valid_friend_name(p_name),
    case when inviter is not null then 'friend' else p_signup_source end, inviter, 0)
  on conflict(id) do nothing;
  select * into strict result from public.profiles where id = invitee;
  return result;
end $$;

revoke execute on function public.onboard(text,text,text,text,boolean,text,uuid) from public, anon;
grant execute on function public.onboard(text,text,text,text,boolean,text,uuid) to authenticated;

create or replace function private.study_reminder_body(p_language text, p_target text, p_source text)
returns text language sql immutable set search_path = '' as $$
  select case when p_source is null then
    case p_language
      when 'ko' then '오늘은 어떤 말을 하셨나요? 기억나는 표현을 한 문장 남겨 보세요.'
      when 'ja' then '今日はどんなことを話しましたか？思い出した一文を残してみましょう。'
      when 'ar' then 'ماذا قلت اليوم؟ احفظ جملة تتذكرها.'
      when 'zh' then '今天你说了什么？记下一句还记得的话吧。'
      else 'What did you say today? Save a sentence you remember.'
    end
  else
    case p_language
      when 'ko' then format('“%s” %s로 어떻게 말할까요?', p_source,
        case p_target when 'en' then '영어' when 'ja' then '일본어' when 'zh' then '중국어' else '한국어' end)
      when 'ja' then format('「%s」は%sでどう言いますか？', p_source,
        case p_target when 'en' then '英語' when 'ko' then '韓国語' when 'zh' then '中国語' else '日本語' end)
      when 'ar' then format('كيف تقول «%s» %s؟', p_source,
        case p_target when 'en' then 'بالإنجليزية' when 'ja' then 'باليابانية' when 'zh' then 'بالصينية' else 'بالكورية' end)
      when 'zh' then format('“%s”用%s怎么说？', p_source,
        case p_target when 'ja' then '日语' when 'ko' then '韩语' when 'zh' then '中文' else '英语' end)
      else format('How do you say “%s” in %s?', p_source,
        case p_target when 'ja' then 'Japanese' when 'ko' then 'Korean' when 'zh' then 'Chinese' else 'English' end)
    end
  end;
$$;

commit;
