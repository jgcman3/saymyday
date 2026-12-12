begin;

alter table public.profiles add column home_guide_pending boolean not null default false;

create or replace function public.advance_starter(p_step integer, p_finish boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  learner uuid := auth.uid();
  learning_language text;
  finished boolean := p_finish is true or p_step = 4;
begin
  select p.target_language into learning_language from public.profiles p
    where p.id = learner and p.starter_step = p_step and p.account_deletion_requested_at is null
    for update;
  if not found then return; end if;

  if not exists (select 1 from public.card_variants c where c.user_id = learner and c.target_language = learning_language) then
    raise exception 'first_sentence_required';
  end if;

  update public.profiles
    set starter_step = case when finished then null else p_step + 1 end,
        onboarding_welcome_pending = finished,
        home_guide_pending = finished
    where id = learner;
end $$;

create function public.acknowledge_home_guide() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set home_guide_pending = false
    where id = auth.uid() and home_guide_pending and starter_step is null
      and not onboarding_welcome_pending and account_deletion_requested_at is null;
$$;

revoke execute on function public.acknowledge_home_guide() from public, anon;
grant execute on function public.acknowledge_home_guide() to authenticated;

commit;
