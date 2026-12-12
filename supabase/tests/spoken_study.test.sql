begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users(id,email) values ('11111111-1111-4111-8111-111111111111','spoken-study@test.invalid');
insert into public.profiles(id,source_language,target_language,timezone,friend_name)
  values ('11111111-1111-4111-8111-111111111111','ko','en','Asia/Seoul','Test learner');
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
select public.expose_answer('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select ok((select spoken and not success and exposed and day=(clock_timestamp() at time zone 'Asia/Seoul')::date
  from public.record_study_event('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-8ddd-dddddddddddd',false,true)),
  'the write returns the authoritative method, result, exposure, and learner date');
select results_eq(
  $$select id,card_id,day,success,exposed,created_at,spoken from public.record_study_event('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-8ddd-dddddddddddd',false,false)$$,
  $$select id,card_id,day,success,exposed,created_at,spoken from public.study_events where id='dddddddd-dddd-4ddd-8ddd-dddddddddddd'$$,
  'a retry returns the persisted event unchanged');
select is((select count(*)::int from public.study_events where spoken),1,'a retry does not duplicate the voice event');
select throws_ok(
  $$select public.record_study_event('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',gen_random_uuid(),true,false)$$,
  'P0001','card_not_found','the read result does not bypass card validation');
select is((select count(*)::int from public.study_events),2,'only valid attempts were stored');
select ok(not has_function_privilege('anon','public.record_study_event(uuid,uuid,boolean,boolean)','execute'),
  'an anonymous visitor cannot write or read a study result');

select * from finish();
rollback;
