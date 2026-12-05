-- Keep expired workers' paths even after a new worker takes over the card.
create trigger superseded_audio after update of lease_id on public.media_assets
for each row when (old.lease_id is distinct from new.lease_id)
execute function public.queue_deleted_audio();
