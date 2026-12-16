begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users(id, email) values
  ('e4000000-0000-4000-8000-000000000001', 'first-sentences@test.invalid'),
  ('e4000000-0000-4000-8000-000000000002', 'first-sentences-same-name@test.invalid');

select ok(not has_function_privilege('anon', 'public.save_starter_card(integer,uuid,uuid,integer)', 'execute'), 'starter saves require authentication');
select ok(not has_function_privilege('anon', 'public.acknowledge_home_guide()', 'execute'), 'the home guide acknowledgement requires authentication');
select ok(not has_function_privilege('authenticated', 'public.begin_account_deletion(uuid)', 'execute'), 'account deletion preparation is service-only');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000001', true);
select is((public.complete_signup('ko','en','UTC','하늘','friend')).signup_source, 'friend', 'signup stores how the user found the app');
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000002', true);
select is((public.complete_signup('ko','en','UTC','하늘')).starter_step, 0, 'new accounts start with the first sentence prompt');
select is((select onboarding_welcome_pending from public.profiles), false, 'welcome waits until first-sentences setup ends');
select is((select friend_name from public.profiles), '하늘', 'two accounts can use the same nickname');
select throws_ok($$select public.advance_starter(0, true)$$, 'P0001', 'first_sentence_required', 'setup cannot finish before the first card is saved');
select throws_ok($$select public.advance_starter(0)$$, 'P0001', 'first_sentence_required', 'step zero cannot be skipped either');
select is((select starter_step from public.profiles), 0, 'the first prompt remains active after a rejected skip');

reset role;
insert into public.translation_previews(id,user_id,source,answer,target_language)
select ('e4100000-0000-4000-8000-00000000000' || n)::uuid, 'e4000000-0000-4000-8000-000000000001',
  '첫 문장 ' || n, 'Sentence ' || n, 'en'
from generate_series(1,5) as n;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000001', true);
select lives_ok($$do $body$
begin
  for n in 1..5 loop
    perform public.save_starter_card(n-1, ('e4100000-0000-4000-8000-00000000000' || n)::uuid,
      ('e4200000-0000-4000-8000-00000000000' || n)::uuid, 0);
  end loop;
end $body$; $$, 'saving each sentence advances the active step');
select is((select starter_step from public.profiles), null::integer, 'saving the fifth sentence completes setup');
select is((select onboarding_welcome_pending from public.profiles), true, 'fifth sentence makes the welcome pending');
select is((select count(*) from public.card_variants), 5::bigint, 'all five sentences are actually registered');
select is(public.save_starter_card(0,'e4100000-0000-4000-8000-000000000001','e4200000-0000-4000-8000-000000000001',0),
  (select card_id from public.quota_ledger where request_id = 'e4200000-0000-4000-8000-000000000001'), 'retry returns the original card ID');
select is((select count(*) from public.card_variants), 5::bigint, 'retry does not create a sixth card');
select throws_ok($$select public.save_starter_card(0,'e4100000-0000-4000-8000-000000000001','e4200000-0000-4000-8000-000000000099',0)$$,
  'P0001', 'starter_step_changed', 'a user without a pending setup step cannot start a new save');
select public.acknowledge_home_guide();
select lives_ok('select public.acknowledge_onboarding_welcome()', 'start button acknowledges the welcome');
select is((select onboarding_welcome_pending from public.profiles), false, 'acknowledged welcome does not return');
select is((select home_guide_pending from public.profiles), true, 'the guide remains pending until the user reaches Home');
select lives_ok('select public.acknowledge_home_guide()', 'the guide can be dismissed on Home');
select public.acknowledge_home_guide();
select is((select home_guide_pending from public.profiles), false, 'dismissal persists and can safely be retried');

reset role;
insert into auth.users(id, email) values ('e4000000-0000-4000-8000-000000000003', 'first-sentences-later@test.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000003', true);
select is((public.complete_signup('en','ko','UTC','Star')).onboarding_welcome_pending, false, 'welcome waits until first-sentences setup ends');
reset role;
insert into public.translation_previews(id,user_id,source,answer,target_language) values
  ('e4100000-0000-4000-8000-000000000006', 'e4000000-0000-4000-8000-000000000003', 'Good morning.', '좋은 아침이에요.', 'ko');
set local role authenticated;
select public.save_starter_card(0,'e4100000-0000-4000-8000-000000000006','e4200000-0000-4000-8000-000000000006',0);
select public.advance_starter(1, true);
select is((select onboarding_welcome_pending from public.profiles), true, 'finishing early also leads to the welcome');
select results_eq(
  'select source, answer from public.card_variants join public.phrases on phrases.id = card_variants.phrase_id',
  $$values ('Good morning.'::text, '좋은 아침이에요.'::text)$$,
  'skipping after saving the first card preserves the English original and Korean answer');

select * from finish();
rollback;
