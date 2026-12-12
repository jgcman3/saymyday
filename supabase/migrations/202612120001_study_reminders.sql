begin;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.study_reminder_devices (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references auth.sessions(id) on delete cascade,
  registered_at timestamptz not null default now()
);
create index study_reminder_devices_user on private.study_reminder_devices(user_id);
create index study_reminder_devices_session on private.study_reminder_devices(session_id);

create function public.register_study_reminder_device(p_token text, p_previous_token text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid(); auth_session uuid := (auth.jwt()->>'session_id')::uuid;
begin
  if p_token is null or length(p_token) > 256 or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$' then
    raise exception 'invalid_push_token';
  end if;
  if not exists (select 1 from auth.sessions where id = auth_session and user_id = owner_id) then
    raise exception 'session_required';
  end if;
  insert into private.study_reminder_devices(token, user_id, session_id) values (p_token, owner_id, auth_session)
    on conflict (token) do update set user_id = excluded.user_id, session_id = excluded.session_id, registered_at = now();
  delete from private.study_reminder_devices where user_id = owner_id and token = p_previous_token and token <> p_token;
end $$;

create function public.unregister_study_reminder_device(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from private.study_reminder_devices where token = p_token and user_id = auth.uid();
$$;

revoke all on function public.register_study_reminder_device(text,text), public.unregister_study_reminder_device(text)
  from public, anon;
grant execute on function public.register_study_reminder_device(text,text), public.unregister_study_reminder_device(text)
  to authenticated;

create table private.study_reminder_deliveries (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null,
  day date not null,
  slot text not null check (slot in ('morning','afternoon','evening')),
  queued_at timestamptz not null,
  send_request bigint,
  send_index integer,
  ticket_id text,
  receipt_request bigint,
  outcome text,
  unique (user_id, token, day, slot)
);

create function private.study_reminder_body(p_language text, p_target text, p_source text)
returns text language sql immutable set search_path = '' as $$
  select case when p_source is null then
    case p_language
      when 'ko' then '오늘은 어떤 말을 하셨나요? 기억나는 표현을 한 문장 남겨 보세요.'
      when 'ja' then '今日はどんなことを話しましたか？思い出した一文を残してみましょう。'
      when 'ar' then 'ماذا قلت اليوم؟ احفظ جملة تتذكرها.'
      else 'What did you say today? Save a sentence you remember.'
    end
  else
    case p_language
      when 'ko' then format('“%s” %s로 어떻게 말할까요?', p_source, case p_target when 'en' then '영어' when 'ja' then '일본어' else '한국어' end)
      when 'ja' then format('「%s」は%sでどう言いますか？', p_source, case p_target when 'en' then '英語' when 'ko' then '韓国語' else '日本語' end)
      when 'ar' then format('كيف تقول «%s» %s؟', p_source, case p_target when 'en' then 'بالإنجليزية' when 'ja' then 'باليابانية' else 'بالكورية' end)
      else format('How do you say “%s” in %s?', p_source, case p_target when 'ja' then 'Japanese' when 'ko' then 'Korean' else 'English' end)
    end
  end;
$$;

create function private.claim_study_reminders(p_at timestamptz)
returns table(delivery_id bigint, payload jsonb)
language plpgsql set search_path = '' as $$
declare learner record; phrase text;
begin
  for learner in
    select p.id, p.source_language, p.target_language, local.ts::date as day, timing.slot
    from public.profiles p
    cross join lateral (select p_at at time zone p.timezone as ts) local
    cross join lateral (values ('morning', time '09:00'), ('afternoon', time '14:00'), ('evening', time '18:30')) timing(slot, start_time)
    where local.ts::time >= timing.start_time and local.ts::time < timing.start_time + interval '1 hour'
      and p.account_deletion_requested_at is null and p.starter_step is null and not p.onboarding_welcome_pending
      and exists (
        select 1 from private.study_reminder_devices d
        where d.user_id = p.id and not exists (
          select 1 from private.study_reminder_deliveries sent
          where sent.user_id = p.id and sent.token = d.token and sent.day = local.ts::date and sent.slot = timing.slot
        )
      )
    order by p.id
    for update of p skip locked
  loop
    phrase := null;
    if learner.slot = 'evening' then
      if exists (select 1 from public.quota_ledger where user_id = learner.id and day = learner.day) then continue; end if;
    else
      if exists (select 1 from public.daily_progress where user_id = learner.id and day = learner.day and practiced > 0)
        or exists (select 1 from public.review_sessions where user_id = learner.id and day = learner.day and home_round) then
        continue;
      end if;
      perform public.settle_card_reviews_through(learner.id, learner.day - 1);
      select q.source into phrase
      from public.card_variants c
      join public.phrases q on q.id = c.phrase_id and q.user_id = c.user_id
      left join public.card_memory m on m.card_id = c.id
      where c.user_id = learner.id and c.target_language = learner.target_language
        and (case when m.card_id is null then coalesce(c.review_restart_day, c.created_day) else m.due_day end) <= learner.day
      order by m.card_id is null, coalesce(m.due_day, c.review_restart_day, c.created_day), c.created_day, c.id
      limit 1;
      if phrase is null then continue; end if;
      if char_length(phrase) > 120 then phrase := left(phrase, 119) || '…'; end if;
    end if;

    return query
      with claimed as (
        insert into private.study_reminder_deliveries(user_id, token, day, slot, queued_at)
          select learner.id, d.token, learner.day, learner.slot, p_at
          from private.study_reminder_devices d join auth.sessions s on s.id = d.session_id
          where d.user_id = learner.id and (s.not_after is null or s.not_after > p_at)
          on conflict (user_id, token, day, slot) do nothing
          returning id, token
      )
      select claimed.id, jsonb_build_object(
        'to', claimed.token, 'title', 'SayMyDay', 'body', private.study_reminder_body(learner.source_language, learner.target_language, phrase),
        'channelId', 'saymyday.study-reminders', 'sound', 'default', 'ttl', 1800,
        'data', jsonb_build_object('studyReminder', case when phrase is null then 'register' else 'review' end)
      ) from claimed;
  end loop;
end $$;

create function private.dispatch_study_reminders() returns void language plpgsql set search_path = '' as $$
declare batch record; request_id bigint;
begin
  with tickets as (
    select d.id, response.status_code,
      case when response.status_code = 200 then response.content::jsonb->'data'->d.send_index end as ticket
    from private.study_reminder_deliveries d join net._http_response response on response.id = d.send_request
    where d.ticket_id is null and d.outcome is null
  )
  update private.study_reminder_deliveries d
    set ticket_id = tickets.ticket->>'id',
        outcome = case when tickets.ticket->>'status' = 'ok' and tickets.ticket->>'id' is not null then null
          when tickets.status_code = 200 then coalesce(tickets.ticket#>>'{details,error}', 'invalid_ticket')
          else 'http_' || coalesce(tickets.status_code::text, 'timeout') end
    from tickets where d.id = tickets.id;

  with receipts as (
    select d.id,
      case when response.status_code = 200 then response.content::jsonb->'data'->d.ticket_id end as receipt
    from private.study_reminder_deliveries d join net._http_response response on response.id = d.receipt_request
    where d.outcome is null
  )
  update private.study_reminder_deliveries d
    set receipt_request = null,
        outcome = case when receipts.receipt->>'status' = 'ok' then 'accepted'
          when receipts.receipt->>'status' = 'error' then coalesce(receipts.receipt#>>'{details,error}', 'delivery_failed')
          when d.queued_at < now() - interval '1 hour' then 'receipt_unavailable' end
    from receipts where d.id = receipts.id;

  delete from private.study_reminder_devices device using private.study_reminder_deliveries d
    where d.outcome = 'DeviceNotRegistered' and device.token = d.token and device.user_id = d.user_id
      and device.registered_at <= d.queued_at;
  -- A rate-limited request was rejected before Expo accepted any of its messages.
  delete from private.study_reminder_deliveries where outcome = 'http_429' and queued_at >= now() - interval '30 minutes';

  for batch in
    select array_agg(id) as ids, jsonb_build_object('ids', jsonb_agg(ticket_id)) as body
    from (
      select id, ticket_id, (row_number() over (order by id) - 1) / 100 as batch_number
      from private.study_reminder_deliveries
      where ticket_id is not null and receipt_request is null and outcome is null
        and queued_at between now() - interval '1 hour' and now() - interval '15 minutes'
    ) candidates
    group by batch_number
  loop
    request_id := net.http_post('https://exp.host/--/api/v2/push/getReceipts', batch.body, timeout_milliseconds := 10000);
    update private.study_reminder_deliveries set receipt_request = request_id where id = any(batch.ids);
  end loop;

  for batch in
    select array_agg(delivery_id order by delivery_id) as ids, jsonb_agg(payload order by delivery_id) as body
    from (
      select *, (row_number() over (order by delivery_id) - 1) / 100 as batch_number
      from private.claim_study_reminders(statement_timestamp())
    ) candidates
    group by batch_number
  loop
    request_id := net.http_post('https://exp.host/--/api/v2/push/send', batch.body, timeout_milliseconds := 10000);
    update private.study_reminder_deliveries set send_request = request_id, send_index = array_position(batch.ids, id) - 1
      where id = any(batch.ids);
  end loop;

  delete from private.study_reminder_deliveries where queued_at < now() - interval '7 days';
end $$;

select cron.schedule('saymyday-study-reminders', '*/5 * * * *', 'select private.dispatch_study_reminders()');

commit;
