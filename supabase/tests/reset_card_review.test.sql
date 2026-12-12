begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users(id,email) values
  ('11111111-1111-4111-8111-111111111111','review-reset@test.invalid'),
  ('22222222-2222-4222-8222-222222222222','other-reviewer@test.invalid');
insert into public.profiles(id,source_language,target_language,timezone,friend_name) values
  ('11111111-1111-4111-8111-111111111111','ko','en','Asia/Seoul','Test learner'),
  ('22222222-2222-4222-8222-222222222222','ko','en','Asia/Seoul','Test learner');
insert into public.phrases(id,user_id,source) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','어제 완료한 문장'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111111','오늘 연습한 문장');
insert into public.card_variants(id,phrase_id,user_id,target_language,answer,created_day) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111',
    'en','A sentence completed yesterday.',(now() at time zone 'Asia/Seoul')::date-14),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111111',
    'en','A remembered sentence practiced today.',(now() at time zone 'Asia/Seoul')::date-14);
insert into public.study_events(id,user_id,card_id,day,success,exposed,created_at)
  select gen_random_uuid(),c.user_id,c.id,c.created_day+milestone.days,true,false,(c.created_day+milestone.days)::timestamptz
  from public.card_variants c cross join unnest(array[0,2,6,13]) as milestone(days)
  where c.user_id='11111111-1111-4111-8111-111111111111'
  order by c.id,milestone.days;
insert into public.study_events(id,user_id,card_id,day,success,exposed)
  values(gen_random_uuid(),'11111111-1111-4111-8111-111111111111','dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    (now() at time zone 'Asia/Seoul')::date,true,false);

set local role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
select throws_ok($$select public.reset_card_review('cccccccc-cccc-4ccc-8ccc-cccccccccccc')$$,
  'P0001','card_not_found','a learner cannot move another learner''s sentence');
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select is(public.settle_card_reviews(),2,'both sentences count as perfect after yesterday is settled');
select lives_ok($$select public.reset_card_review('cccccccc-cccc-4ccc-8ccc-cccccccccccc')$$,'move yesterday''s perfect sentence');
select lives_ok($$select public.reset_card_review('dddddddd-dddd-4ddd-8ddd-dddddddddddd')$$,'move a perfect sentence already practiced today');
select lives_ok($$select public.reset_card_review('cccccccc-cccc-4ccc-8ccc-cccccccccccc')$$,'retry the same move safely');
reset role;
select is((select count(*)::int from public.card_memory where user_id='11111111-1111-4111-8111-111111111111' and remembered),0,'moved sentences no longer count as currently perfect');
select is((select due_day from public.card_memory where card_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  (now() at time zone 'Asia/Seoul')::date,'a sentence not practiced today is due today');
select is((select review_restart_day from public.card_variants where id='dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
  (now() at time zone 'Asia/Seoul')::date+1,'a sentence already practiced today resumes tomorrow');
select is((select count(*)::int from public.study_events where user_id='11111111-1111-4111-8111-111111111111'),9,'moving a sentence keeps every attempt');
select is((select peak_remembered from public.language_progress where user_id='11111111-1111-4111-8111-111111111111'),2,'moving a sentence keeps the historical goal peak');

set local role authenticated;
select lives_ok($$select public.record_study('cccccccc-cccc-4ccc-8ccc-cccccccccccc',gen_random_uuid(),true)$$,
  'the moved sentence can start a new cycle today');
reset role;
select ok((select success_days='{}' and due_day=(now() at time zone 'Asia/Seoul')::date
  from public.card_memory where card_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'), 'a new success stays pending that day');
select public.settle_card_reviews_through('11111111-1111-4111-8111-111111111111',(now() at time zone 'Asia/Seoul')::date);
select ok((select success_days=array[(now() at time zone 'Asia/Seoul')::date] and due_day=(now() at time zone 'Asia/Seoul')::date+2
  from public.card_memory where card_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'), 'settled success schedules day three of the new cycle');

select * from finish();
rollback;
