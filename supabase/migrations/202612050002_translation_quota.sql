create or replace function public.allow_translation(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; today date;
begin
  select * into p from public.profiles where id=p_user for update;
  if not found then return false; end if;
  today := (now() at time zone p.timezone)::date;
  if p.signup_remaining=0 and (
    p.exhausted_day is null or today<=p.exhausted_day or
    (select count(*) from public.quota_ledger where user_id=p_user and day=today and bucket='daily')>=10
  ) then raise exception 'quota_exhausted'; end if;
  delete from public.api_requests where user_id=p_user and created_at<now()-interval '1 minute';
  delete from public.translation_previews where user_id=p_user and expires_at<now();
  if (select count(*) from public.api_requests where user_id=p_user)>=10 then return false; end if;
  insert into public.api_requests(user_id) values(p_user);
  return true;
end $$;
