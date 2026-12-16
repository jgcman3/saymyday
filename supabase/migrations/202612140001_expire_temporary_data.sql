begin;

create index translation_previews_expires_at on public.translation_previews(expires_at);
create index api_requests_created_at on public.api_requests(created_at);

select cron.schedule('saymyday-expire-temporary-data', '12 * * * *', $$
  delete from public.translation_previews where expires_at <= now();
  delete from public.api_requests where created_at < now() - interval '1 hour';
$$);

commit;
