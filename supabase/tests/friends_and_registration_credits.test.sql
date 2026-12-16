begin;
create extension if not exists pgtap with schema extensions;
select plan(49);
select ok(to_regprocedure('public.accept_friend_invite(uuid,text)') is null, 'no legacy overload can reward existing accounts');
select ok(to_regprocedure('public.prepare_friend_invite(text)') is null, 'no unused nickname parameter');
select ok(not has_function_privilege('anon', 'public.prepare_friend_invite()', 'execute'), 'anonymous users cannot generate a code');

insert into auth.users(id, email) values
  ('f1000000-0000-4000-8000-000000000001', 'friend-inviter@test.invalid'),
  ('f1000000-0000-4000-8000-000000000002', 'friend-first@test.invalid'),
  ('f1000000-0000-4000-8000-000000000003', 'friend-second@test.invalid'),
  ('f1000000-0000-4000-8000-000000000004', 'friend-not-onboarded@test.invalid');
insert into public.profiles(id, source_language, target_language, timezone, friend_name) values
  ('f1000000-0000-4000-8000-000000000001', 'ko', 'en', 'Pacific/Pago_Pago', '윤아'),
  ('f1000000-0000-4000-8000-000000000002', 'ko', 'en', 'Pacific/Kiritimati', '민준'),
  ('f1000000-0000-4000-8000-000000000003', 'ko', 'ja', 'UTC', '수현');

select ok(not has_function_privilege('anon', 'public.list_friends()', 'execute'), 'friend summaries require authentication');
select ok(not has_function_privilege('anon', 'public.accept_friend_invite(uuid)', 'execute'), 'anonymous users cannot accept');
select ok(not has_function_privilege('anon', 'public.record_app_entry()', 'execute'), 'recording a visit requires authentication');
select ok(not has_table_privilege('authenticated', 'public.friendships', 'select'), 'friendships are accessible through scoped functions');
select ok(not has_function_privilege('authenticated', 'public.friend_activity(uuid)', 'execute'), 'internal friend lookup is private');
select ok(not has_function_privilege('authenticated', 'public.registration_balance(uuid,date)', 'execute'), 'internal quota balances are private');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000001', true);
select results_eq($$select daily_limit, daily_remaining, signup_remaining, invite_remaining from public.today_registration_status()$$,
  $$values (5, 5, 30, 0)$$, 'new account has 30 signup credits and its independent daily quota');
select set_config('test.friends.inviter_code', public.prepare_friend_invite()::text, true);
select is(public.prepare_friend_invite()::text, current_setting('test.friends.inviter_code'), 'sharing again keeps the same invite code');
select is((select friend_name from public.profiles), '윤아', 'preparing an invite preserves the signup nickname');
select is((select invite_remaining from public.today_registration_status()), 0, 'creating an invite alone does not grant credits');
select throws_ok($$select public.accept_friend_invite(current_setting('test.friends.inviter_code')::uuid)$$,
  'P0001', 'self_friend_invite', 'a user cannot accept their own invite');
select throws_ok($$select public.accept_friend_invite(gen_random_uuid())$$,
  'P0001', 'invalid_friend_code', 'unknown codes cannot create a friendship');
select is_empty($$select * from public.list_friends()$$, 'friends only appear after acceptance');

select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000004', true);
select throws_ok($$select public.accept_friend_invite(current_setting('test.friends.inviter_code')::uuid)$$,
  'P0001', 'profile_required', 'invitees complete onboarding before accepting');

select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000002', true);
select is(public.accept_friend_invite(current_setting('test.friends.inviter_code')::uuid), true, 'a valid invite connects the accounts');
select is(public.accept_friend_invite(current_setting('test.friends.inviter_code')::uuid), false, 'retry does not create another friendship');
select is((select display_name from public.list_friends()), '윤아', 'the relationship is mutual and uses the chosen display name');
select is((select invite_remaining from public.today_registration_status()), 0, 'the invitee keeps their signup balance without an inviter bonus');
select set_config('test.friends.invitee_code', public.prepare_friend_invite()::text, true);

select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000001', true);
select is(public.accept_friend_invite(current_setting('test.friends.invitee_code')::uuid), false, 'a reciprocal invite cannot create another friendship');
select is((select invite_remaining from public.today_registration_status()), 0, 'connecting existing accounts does not grant credits');
select is_empty($$select * from public.today_active_friends()$$, 'inactive friends are absent from Home');

select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000002', true);
select lives_ok($$select public.record_app_entry()$$, 'a friend can appear as soon as they open the app');
select is((select last_app_entry_day from public.profiles), (now() at time zone 'Pacific/Kiritimati')::date,
  'app entry uses the friend’s local day');
select is_empty($$select * from public.daily_progress$$, 'app entry does not advance the streak or record practice');
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000001', true);
select results_eq($$select display_name from public.today_active_friends()$$, $$values ('민준'::text)$$,
  'Home shows a friend as soon as they enter today');
reset role;
update public.profiles set last_app_entry_day = (now() at time zone timezone)::date - 1
  where id = 'f1000000-0000-4000-8000-000000000002';
set local role authenticated;
select is_empty($$select * from public.today_active_friends()$$, 'a visit on a previous day does not appear on Home');

select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000003', true);
select is(public.accept_friend_invite(current_setting('test.friends.inviter_code')::uuid), true, 'a second friend can accept the same code');
select results_eq($$select display_name from public.list_friends()$$, $$values ('윤아'::text)$$, 'friends of friends are private');

reset role;
insert into auth.identities(provider_id, user_id, identity_data, provider) values
  ('test-google-minjun', 'f1000000-0000-4000-8000-000000000002', '{"picture":"https://lh3.googleusercontent.com/friend-photo.png"}', 'google'),
  ('test-google-suhyeon', 'f1000000-0000-4000-8000-000000000003', '{"avatar_url":"https://lh3.googleusercontent.com.invalid/friend-photo.png"}', 'google');
insert into public.daily_progress(user_id, day, practiced)
select 'f1000000-0000-4000-8000-000000000002', (now() at time zone 'Pacific/Kiritimati')::date - n, 1
from generate_series(0, 6) n;
insert into public.language_progress(user_id, target_language, peak_remembered) values
  ('f1000000-0000-4000-8000-000000000002', 'en', 60),
  ('f1000000-0000-4000-8000-000000000002', 'ja', 200);
insert into public.quota_ledger(request_id, user_id, day, bucket)
select gen_random_uuid(), 'f1000000-0000-4000-8000-000000000001', (now() at time zone 'Pacific/Pago_Pago')::date, 'daily'
from generate_series(1, 4);
insert into public.quota_ledger(request_id, user_id, day, bucket)
values (gen_random_uuid(), 'f1000000-0000-4000-8000-000000000003', (now() at time zone 'UTC')::date, 'daily');
insert into public.translation_previews(id, user_id, source, answer, target_language) values
  ('f2000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000001', '하루 한도', 'Daily quota.', 'en'),
  ('f2000000-0000-4000-8000-000000000002', 'f1000000-0000-4000-8000-000000000001', '가입 등록권', 'Signup credit.', 'en'),
  ('f2000000-0000-4000-8000-000000000003', 'f1000000-0000-4000-8000-000000000001', '초대 등록권', 'Invite credit.', 'en'),
  ('f2000000-0000-4000-8000-000000000004', 'f1000000-0000-4000-8000-000000000001', '한도 초과', 'Out of credits.', 'en');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000001', true);
select is((select invite_remaining from public.today_registration_status()), 0, 'multiple existing-account invites still grant no credits');
select results_eq($$select target_language, longest_streak, peak_remembered, studied_today from public.list_friends() where display_name = '민준'$$,
  $$values ('en'::text, 7, 60, true)$$, 'friend summaries use the friend’s learning day and active language');
select results_eq($$select display_name, active_total from public.today_active_friends() order by display_name$$,
  $$select name, 2 from (values ('민준'::text), ('수현'::text)) a(name) order by name$$,
  'today’s first review or registration counts as activity');
select results_eq($$select display_name, avatar_url from public.today_active_friends() order by display_name$$,
  $$select name, avatar from (values ('민준'::text, 'https://lh3.googleusercontent.com/friend-photo.png'::text),
    ('수현'::text, null::text)) a(name, avatar) order by name$$,
  'active friends expose supported Google photos and fall back for other URLs');
select results_eq($$select display_name, avatar_url from public.list_friends() order by display_name$$,
  $$select name, avatar from (values ('민준'::text, 'https://lh3.googleusercontent.com/friend-photo.png'::text),
    ('수현'::text, null::text)) a(name, avatar) order by name$$,
  'the friend list shares the same supported photos and fallback as Home');
select results_eq($$select display_name, active_total from public.today_active_friends(1, 1)$$,
  $$values ('수현'::text, 2)$$, 'the expanded list can page through friends with the same total count');
select is_empty($$select id from public.profiles where id = 'f1000000-0000-4000-8000-000000000002'$$,
  'friendship does not expose the full profile');

select lives_ok($$select public.save_card('f2000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000001')$$,
  'remaining daily quota can be spent');
select results_eq($$select daily_remaining, signup_remaining, invite_remaining from public.today_registration_status()$$,
  $$values (0, 30, 0)$$, 'daily quota is used before carried credits');
select lives_ok($$select public.save_card('f2000000-0000-4000-8000-000000000002', 'f3000000-0000-4000-8000-000000000002')$$,
  'signup balance can be spent after the daily limit');
select results_eq($$select registered, signup_remaining, invite_remaining from public.today_registration_status()$$,
  $$values (6, 29, 0)$$, 'signup credits reduce the balance once and count as registrations');

reset role;
update public.profiles set signup_remaining = 0, invite_remaining = 1 where id = 'f1000000-0000-4000-8000-000000000001';
select is(public.allow_translation('f1000000-0000-4000-8000-000000000001'), true, 'translation accepts an available invite credit');
set local role authenticated;
select lives_ok($$select public.save_card('f2000000-0000-4000-8000-000000000003', 'f3000000-0000-4000-8000-000000000003')$$,
  'invite credits can fund a registration');
select is((select bucket from public.quota_ledger where request_id = 'f3000000-0000-4000-8000-000000000003'), 'invite',
  'invite spending is recorded in the ledger');
select is(public.save_card('f2000000-0000-4000-8000-000000000003', 'f3000000-0000-4000-8000-000000000003'),
  (select card_id from public.quota_ledger where request_id = 'f3000000-0000-4000-8000-000000000003'), 'an invite-funded save can retry at zero balance');
select throws_ok($$select public.save_card('f2000000-0000-4000-8000-000000000004', gen_random_uuid())$$,
  'P0001', 'quota_exhausted', 'saves stop when both the daily quota and credits are exhausted');
reset role;
select throws_ok($$select public.allow_translation('f1000000-0000-4000-8000-000000000001')$$,
  'P0001', 'quota_exhausted', 'translation uses the same exhaustion rule');
select is((select daily_remaining from public.registration_balance('f1000000-0000-4000-8000-000000000001',
  (now() at time zone 'Pacific/Pago_Pago')::date + 1)), 5, 'the next day grants a fresh daily quota');

select * from finish();
rollback;
