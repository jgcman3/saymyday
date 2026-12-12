begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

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
insert into public.review_sessions(user_id,session_id,day,ordinal,completed_at) values
  ('662d578f-5d54-49f3-9ac0-d0c40860edb3',gen_random_uuid(),(now() at time zone 'Asia/Seoul')::date,1,null),
  ('662d578f-5d54-49f3-9ac0-d0c40860edb3',gen_random_uuid(),(now() at time zone 'Asia/Seoul')::date-1,1,
    (((now() at time zone 'Asia/Seoul')::date-1)+time '19:00') at time zone 'Asia/Seoul');

set local role authenticated;
select set_config('request.jwt.claim.sub','662d578f-5d54-49f3-9ac0-d0c40860edb3',true);
select is((select day from public.today_learning_progress()),(now() at time zone 'Asia/Seoul')::date,'uses the learner''s calendar day');
select is((select registered from public.today_learning_progress()),2,'counts today''s saved sentences from both quota buckets');
select ok((select not daytime_reviewed and not evening_reviewed from public.today_learning_progress()),'older days and rounds without completion times cannot mark either time period');

reset role;
insert into public.review_sessions(user_id,session_id,day,ordinal,completed_at)
values ('662d578f-5d54-49f3-9ac0-d0c40860edb3',gen_random_uuid(),(now() at time zone 'Asia/Seoul')::date,2,
  ((now() at time zone 'Asia/Seoul')::date+time '17:59:59') at time zone 'Asia/Seoul');
set local role authenticated;
select is((select daytime_reviewed from public.today_learning_progress()),true,'a round before 18:00 completes the daytime goal');
select is((select evening_reviewed from public.today_learning_progress()),false,'daytime completion does not fulfill the evening goal');

reset role;
insert into public.review_sessions(user_id,session_id,day,ordinal,completed_at)
values ('662d578f-5d54-49f3-9ac0-d0c40860edb3',gen_random_uuid(),(now() at time zone 'Asia/Seoul')::date,3,
  ((now() at time zone 'Asia/Seoul')::date+time '18:00') at time zone 'Asia/Seoul');
set local role authenticated;
select is((select evening_reviewed from public.today_learning_progress()),true,'18:00 begins the evening period');
select is(public.complete_review('c498b228-2eda-4621-98ab-7cfdaf2689b4'),4,'the existing completion RPC still records a round');
reset role;
select is((select completed_at from public.review_sessions where session_id='c498b228-2eda-4621-98ab-7cfdaf2689b4'),now(),'a new round receives a completion timestamp');

set local role authenticated;
select set_config('request.jwt.claim.sub','842bbbac-9ea6-4cd0-bfcd-52bfaa437f44',true);
select ok((select registered=1 and not daytime_reviewed and not evening_reviewed from public.today_learning_progress()),'each learner sees only their own registration count and completed rounds');
set local role anon;
select throws_ok($$select * from public.today_learning_progress()$$,'42501',null,'anonymous users cannot read daily goals');

select * from finish();
rollback;
