begin;

alter table public.profiles
  add column signup_source text check (signup_source in ('search', 'app_store', 'social', 'friend', 'article', 'other')),
  add column starter_step integer check (starter_step between 0 and 4);

create function public.onboard(p_source text, p_target text, p_timezone text, p_name text, p_signup_source text default null)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare result public.profiles;
begin
  if auth.uid() is null then raise exception 'unauthorized'; end if;
  if not exists (select 1 from pg_timezone_names where name = p_timezone) then raise exception 'invalid_timezone'; end if;
  insert into public.profiles(id, source_language, target_language, timezone, friend_name, signup_source, starter_step)
    values(auth.uid(), p_source, p_target, p_timezone, public.valid_friend_name(p_name), p_signup_source, 0)
    on conflict(id) do nothing;
  select * into strict result from public.profiles where id = auth.uid();
  return result;
end $$;

create function public.advance_starter(p_step integer, p_finish boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
    set starter_step = case when p_finish or p_step = 4 then null else p_step + 1 end
    where id = auth.uid() and starter_step = p_step;
end $$;

create function public.save_starter_card(p_step integer, p_preview uuid, p_request uuid, p_answer_index integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare current_step integer; result uuid;
begin
  select starter_step into strict current_step from public.profiles where id = auth.uid() for update;
  select card_id into result from public.quota_ledger where request_id = p_request and user_id = auth.uid();
  if found then return result; end if;
  if p_step is null or current_step is distinct from p_step then raise exception 'starter_step_changed'; end if;
  result := public.save_card(p_preview, p_request, p_answer_index);
  perform public.advance_starter(p_step);
  return result;
end $$;

revoke execute on function public.onboard(text,text,text,text,text), public.advance_starter(integer,boolean),
  public.save_starter_card(integer,uuid,uuid,integer) from public, anon;
grant execute on function public.onboard(text,text,text,text,text), public.advance_starter(integer,boolean),
  public.save_starter_card(integer,uuid,uuid,integer) to authenticated;

commit;
