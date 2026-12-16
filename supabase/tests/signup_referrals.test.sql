begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users(id) values
  ('e9000000-0000-4000-8000-000000000001'), ('e9000000-0000-4000-8000-000000000002');
insert into public.profiles(id, source_language, target_language, timezone, friend_name, friend_invite_code)
values ('e9000000-0000-4000-8000-000000000001', 'ko', 'en', 'Asia/Seoul', '친구', 'e9100000-0000-4000-8000-000000000001');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e9000000-0000-4000-8000-000000000002', true);
select throws_ok($$select public.complete_signup('ko','en','Asia/Seoul','신규',null,gen_random_uuid())$$,
  'P0001', 'invalid_friend_code', 'an invalid code leaves sign-up pending');
select is_empty('select id from public.profiles', 'invalid codes do not create an account profile');
select is((public.complete_signup('ko','en','Asia/Seoul','신규','search','e9100000-0000-4000-8000-000000000001')).signup_source,
  'friend', 'a valid code records the friend referral');
select is((public.complete_signup('ko','en','Asia/Seoul','신규')).signup_inviter_id,
  'e9000000-0000-4000-8000-000000000001'::uuid, 'retrying sign-up preserves the original referral');
select public.acknowledge_onboarding_welcome();
select is_empty('select * from public.list_friends()', 'a pending sign-up has no new friendship');

select set_config('request.jwt.claim.sub', 'e9000000-0000-4000-8000-000000000001', true);
select is((select invite_remaining from public.today_registration_status()), 0, 'the inviter only earns credits after sign-up completes');
select set_config('request.jwt.claim.sub', 'e9000000-0000-4000-8000-000000000002', true);
reset role;
insert into public.translation_previews(id,user_id,source,answer,target_language)
values ('e9200000-0000-4000-8000-000000000001', 'e9000000-0000-4000-8000-000000000002', '좋은 아침이에요.', 'Good morning.', 'en');
set local role authenticated;
select public.save_starter_card(0,'e9200000-0000-4000-8000-000000000001','e9300000-0000-4000-8000-000000000001',0);
select public.advance_starter(1, true);
select is_empty('select * from public.list_friends()', 'first-sentence setup waits for the final start button');
select lives_ok('select public.acknowledge_onboarding_welcome()', 'finishing sign-up connects the invitee');
select is((select display_name from public.list_friends()), '친구', 'the invitee sees the inviter');
select is((select invite_remaining from public.today_registration_status()), 0, 'the invitee receives their ordinary sign-up allowance');
select public.acknowledge_onboarding_welcome();

select set_config('request.jwt.claim.sub', 'e9000000-0000-4000-8000-000000000001', true);
select is((select display_name from public.list_friends()), '신규', 'the inviter sees their new friend exactly once');
select is((select invite_remaining from public.today_registration_status()), 10, 'a completed referral pays ten credits once even when retried');

select * from finish();
rollback;
