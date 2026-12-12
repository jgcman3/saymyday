begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users(id,email) values
  ('11111111-1111-4111-8111-111111111111','home-review@test.invalid'),
  ('22222222-2222-4222-8222-222222222222','other-reviewer@test.invalid');
insert into public.profiles(id,source_language,target_language,timezone,friend_name) values
  ('11111111-1111-4111-8111-111111111111','ko','en','Asia/Seoul','Test learner'),
  ('22222222-2222-4222-8222-222222222222','ko','en','UTC','Test learner');
insert into public.quota_ledger(request_id,user_id,day,bucket) values
  (gen_random_uuid(),'11111111-1111-4111-8111-111111111111',(now() at time zone 'Asia/Seoul')::date,'signup');
insert into public.review_sessions(user_id,session_id,day,ordinal,home_round)
  values ('11111111-1111-4111-8111-111111111111',gen_random_uuid(),(now() at time zone 'Asia/Seoul')::date-1,1,true);

set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select is((select day from public.today_learning_status()),(now() at time zone 'Asia/Seoul')::date,'uses the learner date');
select is((select registered from public.today_learning_status()),1,'sentence registrations still count');
select is(public.complete_review('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),1,'an ordinary practice round is recorded');
select is((select home_reviewed from public.today_learning_status()),false,'ordinary practice and yesterday do not complete today''s home goal');
select is(public.complete_review('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true),2,'a home round has its own ordinal');
select is((select home_reviewed from public.today_learning_status()),true,'the home round completes today''s goal');
select is(public.complete_review('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true),2,'retries keep the same ordinal');
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
select is((select home_reviewed from public.today_learning_status()),false,'the completion belongs to the learner');
set local role anon;
select throws_ok($$select * from public.today_learning_status()$$,'42501',null,'anonymous clients cannot fetch goal progress');

select * from finish();
rollback;
