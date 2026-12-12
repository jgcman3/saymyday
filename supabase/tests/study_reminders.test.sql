begin;
select plan(15);

insert into auth.users(id) values ('f1000000-0000-4000-8000-000000000001');
insert into auth.sessions(id, user_id) values ('f1100000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000001');
insert into public.profiles(id, source_language, target_language, timezone, friend_name)
  values ('f1000000-0000-4000-8000-000000000001', 'ko', 'en', 'Asia/Seoul', '알림 테스트');
insert into public.phrases(id, user_id, source)
  values ('f1200000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000001', '오늘 산책을 다녀왔어요');
insert into public.card_variants(id, phrase_id, user_id, target_language, answer, created_day)
  values ('f1300000-0000-4000-8000-000000000001', 'f1200000-0000-4000-8000-000000000001',
    'f1000000-0000-4000-8000-000000000001', 'en', 'I went for a walk today.', '2026-12-11');

select ok(not has_function_privilege('anon', 'public.register_study_reminder_device(text,text)', 'execute'), 'anonymous users cannot register devices');
select ok(not has_schema_privilege('authenticated', 'private', 'usage'), 'clients cannot access the device and delivery tables');
select set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-000000000001","session_id":"f1100000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$select public.register_study_reminder_device('invalid')$$, 'P0001', 'invalid_push_token', 'invalid device tokens are rejected');
select lives_ok($$select public.register_study_reminder_device('ExpoPushToken[reminder-test]')$$, 'a user can opt in for the current session');
reset role;

select is((select count(*)::int from private.claim_study_reminders('2026-12-11 23:59Z') where payload->>'to' = 'ExpoPushToken[reminder-test]'), 0, 'no reminder before 09:00 in the user timezone');
select is((select payload->>'body' from private.claim_study_reminders('2026-12-12 00:00Z') where payload->>'to' = 'ExpoPushToken[reminder-test]'),
  '“오늘 산책을 다녀왔어요” 영어로 어떻게 말할까요?', 'the morning reminder includes the actual due sentence and target language');
select is((select count(*)::int from private.claim_study_reminders('2026-12-12 00:05Z') where payload->>'to' = 'ExpoPushToken[reminder-test]'), 0, 'the morning slot is claimed once');
select is((select payload->'data'->>'studyReminder' from private.claim_study_reminders('2026-12-12 05:00Z') where payload->>'to' = 'ExpoPushToken[reminder-test]'), 'review', 'the afternoon reminder is eligible before reviewing');
select is((select count(*)::int from private.claim_study_reminders('2026-12-12 09:29Z') where payload->>'to' = 'ExpoPushToken[reminder-test]'), 0, 'the registration reminder waits until 18:30');
select is((select payload->'data'->>'studyReminder' from private.claim_study_reminders('2026-12-12 09:30Z') where payload->>'to' = 'ExpoPushToken[reminder-test]'), 'register', 'the evening reminder is sent when nothing was saved');

insert into public.study_events(id,user_id,card_id,day,success,exposed)
  values ('f1400000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001',
    'f1300000-0000-4000-8000-000000000001','2026-12-13',true,false);
select is((select count(*)::int from private.claim_study_reminders('2026-12-13 05:00Z') where payload->>'to' = 'ExpoPushToken[reminder-test]'), 0, 'a review attempt suppresses the afternoon reminder');
insert into public.quota_ledger(request_id,user_id,day,bucket)
  values ('f1500000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','2026-12-13','daily');
select is((select count(*)::int from private.claim_study_reminders('2026-12-13 09:30Z') where payload->>'to' = 'ExpoPushToken[reminder-test]'), 0, 'one expression saved suppresses the evening reminder');

select is((select count(*)::int from private.claim_study_reminders('2026-12-14 00:00Z') where payload->>'to' = 'ExpoPushToken[reminder-test]'), 0, 'revised schedule with no due sentences sends no review reminder');
delete from auth.sessions where id = 'f1100000-0000-4000-8000-000000000001';
select is((select count(*)::int from private.study_reminder_devices where token = 'ExpoPushToken[reminder-test]'), 0, 'ending the login session unregisters its device');
select lives_ok($$select private.dispatch_study_reminders()$$, 'the scheduler can process and refresh its deliveries');

select * from finish();
rollback;
