begin;

-- Only complete_signup + acknowledge_onboarding_welcome may grant a referral.
-- The old overload also paid for connections between existing accounts.
drop function if exists public.accept_friend_invite(uuid, text);
revoke execute on function public.accept_friend_invite(uuid) from public, anon;
grant execute on function public.accept_friend_invite(uuid) to authenticated;
drop function public.onboard(text, text, text, text, boolean, text, uuid);
drop function public.mark_learning_started();
drop function public.today_learning_progress();

-- Cheers are in-app. Scheduled study notifications use private.study_reminder_devices.
drop function public.claim_friend_reaction(uuid, uuid, text);
drop function public.register_friend_push_token(text, text);
drop function public.unregister_friend_push_token(text);
drop table public.friend_push_devices;

alter table public.profiles drop column exhausted_day;
alter table public.daily_progress drop column first_success, drop column succeeded;
alter table public.card_practice_days drop column succeeded;

-- The order index also covers (user_id, target_language, created_at desc).
drop index public.cards_user_language;

drop function if exists public.prepare_friend_invite(text);
create or replace function public.prepare_friend_invite() returns uuid
language plpgsql security definer set search_path = '' as $$
declare code uuid;
begin
  select friend_invite_code into code from public.profiles
    where id = auth.uid() and account_deletion_requested_at is null;
  if not found then raise exception 'profile_required'; end if;
  if code is null then
    -- A concurrent first share may already have assigned the code.
    update public.profiles set friend_invite_code = coalesce(friend_invite_code, gen_random_uuid())
      where id = auth.uid() and account_deletion_requested_at is null
      returning friend_invite_code into code;
    if not found then raise exception 'profile_required'; end if;
  end if;
  return code;
end $$;
revoke execute on function public.prepare_friend_invite() from public, anon;
grant execute on function public.prepare_friend_invite() to authenticated;

-- A parsed SQL expression can be inlined when the daily offer scans the catalog.
-- All fields are bound to the composite argument at definition time.
create or replace function public.daily_expression_text(p_expression public.daily_expressions, p_language text) returns text
language sql immutable
  return case p_language when 'ko' then p_expression.ko when 'en' then p_expression.en
    when 'ja' then p_expression.ja when 'zh' then p_expression.zh when 'ar' then p_expression.ar end;

commit;
