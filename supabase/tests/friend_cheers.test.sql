begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users(id, email) values
  ('f6000000-0000-4000-8000-000000000001', 'cheer-sender@test.invalid'),
  ('f6000000-0000-4000-8000-000000000002', 'cheer-first@test.invalid'),
  ('f6000000-0000-4000-8000-000000000003', 'cheer-second@test.invalid');
insert into public.profiles(id, source_language, target_language, timezone, friend_name) values
  ('f6000000-0000-4000-8000-000000000001', 'ko', 'en', 'Pacific/Pago_Pago', '보내는 친구'),
  ('f6000000-0000-4000-8000-000000000002', 'ko', 'en', 'Pacific/Kiritimati', '받는 친구'),
  ('f6000000-0000-4000-8000-000000000003', 'ko', 'ja', 'UTC', '다른 친구');
insert into public.friendships(inviter_id, invited_id) values
  ('f6000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000002'),
  ('f6000000-0000-4000-8000-000000000003', 'f6000000-0000-4000-8000-000000000001');
insert into public.friend_reactions(sender_id, recipient_id, day, reaction, sent_at) values
  ('f6000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000002', (now() at time zone 'Pacific/Pago_Pago')::date - 1, 'cheer',
    ((now() at time zone 'Pacific/Kiritimati')::date::timestamp at time zone 'Pacific/Kiritimati') - interval '1 second'),
  ('f6000000-0000-4000-8000-000000000003', 'f6000000-0000-4000-8000-000000000001', (now() at time zone 'UTC')::date, 'clap', null);

select ok(not has_function_privilege('anon', 'public.send_friend_cheer(uuid)', 'execute'), 'guests cannot send cheers');
select ok(not has_function_privilege('anon', 'public.today_friend_cheers()', 'execute'), 'cheers require an authenticated recipient');
select ok(not has_table_privilege('authenticated', 'public.friend_reactions', 'select'), 'received cheers are available through a scoped function');
select ok(to_regprocedure('public.claim_friend_reaction(uuid,uuid,text)') is null, 'legacy push dispatch is removed');
select ok(to_regprocedure('public.register_friend_push_token(text,text)') is null and to_regprocedure('public.unregister_friend_push_token(text)') is null and to_regclass('public.friend_push_devices') is null, 'cheers have no separate push token storage');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'f6000000-0000-4000-8000-000000000002', true);
select is_empty($$select * from public.today_friend_cheers()$$, 'cheers before the recipient’s midnight are excluded');

select set_config('request.jwt.claim.sub', 'f6000000-0000-4000-8000-000000000001', true);
select is((select reacted_today from public.list_friends() where display_name = '받는 친구'), false, 'yesterday’s send does not use the daily allowance');
select lives_ok($$select public.send_friend_cheer('f6000000-0000-4000-8000-000000000002')$$, 'a friend can receive an in-app cheer without a push device');
select throws_ok($$select public.send_friend_cheer('f6000000-0000-4000-8000-000000000002')$$,
  'P0001', 'reaction_already_sent', 'the same friend can receive one cheer from this sender each day');
select lives_ok($$select public.send_friend_cheer('f6000000-0000-4000-8000-000000000003')$$,
  'a separate friend has an independent allowance');
select throws_ok($$select public.send_friend_cheer('f6000000-0000-4000-8000-000000000001')$$,
  'P0001', 'friend_not_found', 'self cheers are rejected');
select is_empty($$select * from public.today_friend_cheers()$$, 'outgoing cheers and legacy push attempts do not appear on the sender’s Home');

select set_config('request.jwt.claim.sub', 'f6000000-0000-4000-8000-000000000002', true);
select results_eq($$select friend_id, display_name from public.today_friend_cheers()$$,
  $$values ('f6000000-0000-4000-8000-000000000001'::uuid, '보내는 친구'::text)$$, 'today’s cheer shows its sender across time zones');
select throws_ok($$select public.send_friend_cheer('f6000000-0000-4000-8000-000000000003')$$,
  'P0001', 'friend_not_found', 'friends of friends cannot send cheers');
select lives_ok($$select public.send_friend_cheer('f6000000-0000-4000-8000-000000000001')$$, 'a received cheer does not consume the recipient’s own allowance');

select set_config('request.jwt.claim.sub', 'f6000000-0000-4000-8000-000000000003', true);
select is((select count(*)::integer from public.today_friend_cheers()), 1, 'a friend only sees their own incoming cheer');
select throws_ok($$select public.send_friend_cheer('f6000000-0000-4000-8000-000000000001')$$,
  'P0001', 'reaction_already_sent', 'a legacy same-day action still counts toward the allowance');

set local role service_role;
select is((select min(day) from public.friend_reactions where reaction = 'cheer' and sent_at >= now()
    and sender_id = 'f6000000-0000-4000-8000-000000000001'), (now() at time zone 'Pacific/Pago_Pago')::date,
  'the allowance is keyed to the sender’s day');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f6000000-0000-4000-8000-000000000001', true);
select is((select count(*)::integer from public.list_friends() where reacted_today), 2, 'the sender sees both completed daily actions');

select * from finish();
rollback;
