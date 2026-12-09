begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users(id,email) values ('11111111-1111-4111-8111-111111111111','spoken-study@test.invalid');
insert into public.profiles(id,source_language,target_language,timezone)
  values ('11111111-1111-4111-8111-111111111111','ko','en','Asia/Seoul');
insert into public.phrases(id,user_id,source)
  values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','커피 한 잔 주세요.');
insert into public.card_variants(id,phrase_id,user_id,target_language,answer,created_day)
  values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '11111111-1111-4111-8111-111111111111','en','Could I have a coffee, please?',(now() at time zone 'Asia/Seoul')::date);

set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select lives_ok($$select public.record_study('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true)$$,
  'the existing manual study call remains supported');
select is((select spoken from public.study_events where id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'),false,
  'manual success does not complete the speaking goal');
select lives_ok($$select public.record_study('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-8ddd-dddddddddddd',false,true)$$,
  'a gradable spoken answer is recorded even if its meaning is incorrect');
select ok((select spoken and not success and day=(now() at time zone 'Asia/Seoul')::date
  from public.study_events where id='dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
  'the method, result, and learner date are recorded separately');
select lives_ok($$select public.record_study('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-8ddd-dddddddddddd',false,true)$$,
  'a retry preserves the recorded event');
select is((select count(*)::int from public.study_events where spoken),1,'a retry does not duplicate the voice event');

select * from finish();
rollback;
