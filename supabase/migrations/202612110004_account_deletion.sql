begin;

alter table public.profiles add column account_deletion_requested_at timestamptz;

create function public.begin_account_deletion(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
    set account_deletion_requested_at = coalesce(account_deletion_requested_at, now())
    where id = p_user;
  return not exists (
    select 1 from public.media_assets
    where user_id = p_user and object_path is null and lease_until > now()
  );
end $$;

create function public.account_audio_paths(p_user uuid) returns text[]
language sql security definer set search_path = '' as $$
  select array(
    select name from storage.objects
    where bucket_id = 'card-audio' and name like p_user::text || '/%'
    limit 500
  );
$$;

create or replace function public.claim_audio(p_user uuid, p_card uuid, p_lease uuid) returns public.media_assets
language plpgsql security definer set search_path = '' as $$
declare result public.media_assets;
begin
  perform id from public.profiles where id = p_user and account_deletion_requested_at is null for share;
  if not found or not exists(select 1 from public.card_variants where id = p_card and user_id = p_user) then
    raise exception 'card_not_found';
  end if;
  insert into public.media_assets(card_id, user_id, lease_id) values(p_card, p_user, p_lease) on conflict(card_id) do nothing;
  select * into strict result from public.media_assets where card_id = p_card for update;
  if result.object_path is null and result.lease_until < now() then
    update public.media_assets set lease_id = p_lease, lease_until = now() + interval '60 seconds'
      where card_id = p_card returning * into result;
  end if;
  return result;
end $$;

-- Discard entries for audio that was removed through Storage before deleting the Auth user.
create function public.clear_deleted_account_audio_queue() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.audio_cleanup queued where queued.user_id = old.id
    and not exists (
      select 1 from storage.objects where bucket_id = 'card-audio' and name = queued.object_path
    );
  return old;
end $$;

create constraint trigger clear_account_audio_queue after delete on auth.users
deferrable initially deferred for each row execute function public.clear_deleted_account_audio_queue();

revoke execute on function public.begin_account_deletion(uuid), public.account_audio_paths(uuid),
  public.clear_deleted_account_audio_queue() from public, anon, authenticated;
grant execute on function public.begin_account_deletion(uuid), public.account_audio_paths(uuid) to service_role;

commit;
