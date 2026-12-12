begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users(id, email) values
  ('11111111-1111-4111-8111-111111111111', 'quota-long-streak@test.invalid'),
  ('22222222-2222-4222-8222-222222222222', 'quota-new-streak@test.invalid');
insert into public.profiles(id, source_language, target_language, timezone, friend_name) values
  ('11111111-1111-4111-8111-111111111111', 'ko', 'en', 'UTC', 'Test learner'),
  ('22222222-2222-4222-8222-222222222222', 'ko', 'en', 'Asia/Seoul', 'Test learner');
update public.profiles set signup_remaining = 0 where id = '22222222-2222-4222-8222-222222222222';
insert into public.daily_progress(user_id, day, practiced)
select '11111111-1111-4111-8111-111111111111', date '2025-01-01' + n, 1
from generate_series(0, 49) n;

select results_eq($$
  select boundary.days, q.daily_limit
  from (values (0), (1), (2), (3), (6), (7), (9), (10), (19), (20), (49), (50), (51), (52), (90)) boundary(days)
  cross join lateral public.registration_quota('11111111-1111-4111-8111-111111111111', date '2025-01-01' + boundary.days - 1) q
  order by boundary.days
$$, $$
  values (0, 5), (1, 5), (2, 5), (3, 6), (6, 6), (7, 7), (9, 7), (10, 10), (19, 10), (20, 20), (49, 20), (50, 30), (51, 30), (52, 5), (90, 5)
$$, 'the current streak unlocks each daily limit and a missed day resets the limit');
select is((select tiers from public.registration_quota('11111111-1111-4111-8111-111111111111', date '2025-02-19')),
  '[{"streak_days":0,"daily_limit":5},{"streak_days":3,"daily_limit":6},{"streak_days":7,"daily_limit":7},
    {"streak_days":10,"daily_limit":10},{"streak_days":20,"daily_limit":20},{"streak_days":50,"daily_limit":30}]'::jsonb,
  'the streak map receives the same milestones as the quota check');

insert into public.daily_progress(user_id, day, practiced)
select '22222222-2222-4222-8222-222222222222', (now() at time zone 'Asia/Seoul')::date - n, 1
from generate_series(1, 2) n;
insert into public.quota_ledger(request_id, user_id, day, bucket)
select gen_random_uuid(), '22222222-2222-4222-8222-222222222222',
  (now() at time zone 'Asia/Seoul')::date - case when n = 0 then 1 else 0 end,
  case when n = 0 then 'signup' else 'daily' end
from generate_series(0, 4) n;
insert into public.translation_previews(id, user_id, source, answer, alternatives, target_language) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '22222222-2222-4222-8222-222222222222', '다섯 번째 문장', 'Sentence five.', '{}', 'en'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', '여섯 번째 문장', 'Sentence six.', '{"The sixth sentence."}', 'en'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '22222222-2222-4222-8222-222222222222', '일곱 번째 문장', 'Sentence seven.', '{}', 'en');

set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select is((select daily_limit from public.today_registration_status()), 5, 'two study days still have the base limit');
select is((select registered from public.today_registration_status()), 4, 'today’s registrations are counted separately from yesterday’s signup save');
select is((select day from public.today_registration_status()), (now() at time zone 'Asia/Seoul')::date, 'quota follows the profile timezone');
select lives_ok($$select public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd')$$,
  'fifth unique card fits the base quota');
select throws_ok($$select public.save_card('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', gen_random_uuid(), 1)$$,
  'P0001', 'quota_exhausted', 'sixth unique card is blocked before the third practice day');
select is(public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
  (select id from public.card_variants), 'retry at the limit returns the existing card');
select throws_ok($$select public.registration_quota('11111111-1111-4111-8111-111111111111', current_date)$$,
  '42501', null, 'account cannot inspect another user through the internal function');

reset role;
select throws_ok($$select public.allow_translation('22222222-2222-4222-8222-222222222222')$$,
  'P0001', 'quota_exhausted', 'translation uses the same exhausted quota');
set local role authenticated;
select lives_ok($$select public.record_study((select id from public.card_variants), gen_random_uuid(), false)$$,
  'today’s practice completes the third consecutive day');
select is((select daily_limit from public.today_registration_status()), 6, 'the higher limit applies immediately');
reset role;
select is(public.allow_translation('22222222-2222-4222-8222-222222222222'), true, 'unlock reopens translation');

set local role authenticated;
select lives_ok($$select public.save_card('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', gen_random_uuid(), 1)$$,
  'the newly unlocked sixth card can be saved');
select is((select registered from public.today_registration_status()), 6, 'today’s usage includes the unlocked save');
select throws_ok($$select public.save_card('cccccccc-cccc-4ccc-8ccc-cccccccccccc', gen_random_uuid())$$,
  'P0001', 'quota_exhausted', 'the seventh unique card exceeds the upgraded quota');
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select is((select daily_limit from public.today_registration_status()), 5, 'a past fifty-day streak does not increase today’s limit');
select is((select registered from public.today_registration_status()), 0, 'another account has its own daily usage');

select * from finish();
rollback;
