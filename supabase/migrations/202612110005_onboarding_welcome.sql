begin;

alter table public.profiles add column onboarding_welcome_pending boolean not null default false;

create or replace function public.advance_starter(p_step integer, p_finish boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
    set starter_step = case when p_finish or p_step = 4 then null else p_step + 1 end,
        onboarding_welcome_pending = p_finish is true or p_step = 4
    where id = auth.uid() and starter_step = p_step;
end $$;

create function public.acknowledge_onboarding_welcome() returns void
language sql security definer set search_path = '' as $$
  update public.profiles
    set onboarding_welcome_pending = false
    where id = auth.uid() and onboarding_welcome_pending;
$$;

revoke execute on function public.acknowledge_onboarding_welcome() from public, anon;
grant execute on function public.acknowledge_onboarding_welcome() to authenticated;

commit;
