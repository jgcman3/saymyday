begin;
create extension if not exists pgtap with schema extensions;
select plan(6);
select ok(to_regprocedure('public.today_learning_progress()') is null, 'the obsolete time-of-day goal endpoint is absent');

insert into auth.users(id,email) values
  ('662d578f-5d54-49f3-9ac0-d0c40860edb3','daily-learning@test.invalid'),
  ('842bbbac-9ea6-4cd0-bfcd-52bfaa437f44','other-learner@test.invalid');
insert into public.profiles(id,source_language,target_language,timezone,friend_name) values
  ('662d578f-5d54-49f3-9ac0-d0c40860edb3','ko','en','Asia/Seoul','Test learner'),
  ('842bbbac-9ea6-4cd0-bfcd-52bfaa437f44','ko','en','UTC','Test learner');
insert into public.quota_ledger(request_id,user_id,day,bucket) values
  (gen_random_uuid(),'662d578f-5d54-49f3-9ac0-d0c40860edb3',(now() at time zone 'Asia/Seoul')::date,'signup'),
  (gen_random_uuid(),'662d578f-5d54-49f3-9ac0-d0c40860edb3',(now() at time zone 'Asia/Seoul')::date,'daily'),
  (gen_random_uuid(),'662d578f-5d54-49f3-9ac0-d0c40860edb3',(now() at time zone 'Asia/Seoul')::date-1,'signup'),
  (gen_random_uuid(),'842bbbac-9ea6-4cd0-bfcd-52bfaa437f44',(now() at time zone 'UTC')::date,'signup');
set local role authenticated;
select set_config('request.jwt.claim.sub','662d578f-5d54-49f3-9ac0-d0c40860edb3',true);
select is((select day from public.today_learning_status()),(now() at time zone 'Asia/Seoul')::date,'uses the learner''s calendar day');
select is((select registered from public.today_learning_status()),2,'counts today''s saved sentences from both quota buckets');
select is(public.complete_review('c498b228-2eda-4621-98ab-7cfdaf2689b4'),1,'a new practice round is recorded');
reset role;
select is((select completed_at from public.review_sessions where session_id='c498b228-2eda-4621-98ab-7cfdaf2689b4'),now(),'a new round receives a completion timestamp');

set local role authenticated;
select set_config('request.jwt.claim.sub','842bbbac-9ea6-4cd0-bfcd-52bfaa437f44',true);
select is((select registered from public.today_learning_status()),1,'each learner sees only their own registrations');

select * from finish();
rollback;
