begin;

-- The timestamps reflect the latest decision for this account. Only an explicit
-- grant for the current disclosure can enable provider calls.
alter table public.profiles
  add column ai_consent_version integer,
  add column ai_consented_at timestamptz,
  add column ai_revoked_at timestamptz,
  add constraint ai_consent_has_timestamp check (
    (ai_consent_version is null) = (ai_consented_at is null)
    and (ai_revoked_at is null or ai_consent_version is null)
  );

create function public.set_ai_consent(p_version integer, p_allow boolean)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare updated public.profiles;
begin
  if p_version is distinct from 1 or p_allow is null then
    raise exception 'invalid_consent';
  end if;
  update public.profiles set
    ai_consent_version = case when p_allow then p_version end,
    ai_consented_at = case when p_allow then now() end,
    ai_revoked_at = case when not p_allow then now() end
  where id = auth.uid() and account_deletion_requested_at is null
  returning * into strict updated;
  return updated;
end $$;
revoke execute on function public.set_ai_consent(integer,boolean) from public, anon;
grant execute on function public.set_ai_consent(integer,boolean) to authenticated;

commit;
