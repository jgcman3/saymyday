begin;

-- Edge Function requests require explicit table grants when automatic Data API access is off.
grant select, insert on table public.translation_previews to service_role;
grant select, update, delete on table public.media_assets to service_role;
grant select, delete on table public.audio_cleanup to service_role;

commit;
