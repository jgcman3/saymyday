create table public.card_deletions (
  user_id uuid not null references public.profiles on delete cascade,
  request_id uuid not null,
  card_id uuid,
  delete_all boolean not null,
  deleted_count int not null,
  primary key(user_id, request_id)
);
create table public.audio_cleanup (
  object_path text primary key,
  user_id uuid not null,
  ready_at timestamptz not null default now()
);
alter table public.card_deletions enable row level security;
alter table public.audio_cleanup enable row level security;
revoke all on public.card_deletions, public.audio_cleanup from anon, authenticated;

create function public.queue_deleted_audio() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audio_cleanup(object_path,user_id,ready_at)
    values(coalesce(old.object_path,old.user_id::text||'/'||old.card_id::text||'/'||old.lease_id::text||'.mp3'), old.user_id,
      case when old.object_path is null then greatest(now(),old.lease_until)+interval '10 minutes' else now() end)
    on conflict(object_path) do nothing;
  return old;
end $$;
create trigger deleted_audio after delete on public.media_assets for each row execute function public.queue_deleted_audio();
revoke execute on function public.queue_deleted_audio() from public,anon,authenticated;

create function public.delete_cards(p_request uuid, p_card uuid, p_all boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare owner uuid; previous public.card_deletions; removed int;
begin
  if p_request is null or p_all is null or (p_all and p_card is not null) or (not p_all and p_card is null) then raise exception 'invalid_request'; end if;
  select id into strict owner from public.profiles where id=auth.uid() for update;
  select * into previous from public.card_deletions where user_id=owner and request_id=p_request;
  if found then
    if previous.delete_all<>p_all or previous.card_id is distinct from p_card then raise exception 'invalid_request'; end if;
    return previous.deleted_count;
  end if;
  delete from public.phrases p where p.user_id=owner and (p_all or exists (
    select 1 from public.card_variants c where c.phrase_id=p.id and c.user_id=owner and c.id=p_card));
  get diagnostics removed = row_count;
  insert into public.card_deletions values(owner,p_request,p_card,p_all,removed);
  return removed;
end $$;
revoke execute on function public.delete_cards(uuid,uuid,boolean) from public,anon;
grant execute on function public.delete_cards(uuid,uuid,boolean) to authenticated;
