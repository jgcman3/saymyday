begin;

update storage.buckets
set allowed_mime_types = array_append(allowed_mime_types, 'audio/wav')
where id = 'card-audio' and allowed_mime_types is not null
  and not ('audio/wav' = any (allowed_mime_types));

create or replace function public.queue_deleted_audio() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audio_cleanup(object_path, user_id, ready_at)
  select paths.path, old.user_id,
    case when old.object_path is null then greatest(now(), old.lease_until) + interval '10 minutes' else now() end
  from unnest(case when old.object_path is not null then array[old.object_path] else array[
    old.user_id::text || '/' || old.card_id::text || '/' || old.lease_id::text || '.mp3',
    old.user_id::text || '/' || old.card_id::text || '/' || old.lease_id::text || '.wav'
  ] end) as paths(path)
  on conflict(object_path) do nothing;
  return old;
end $$;

commit;
