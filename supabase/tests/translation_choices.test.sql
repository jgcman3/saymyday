begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users(id,email) values
 ('11111111-1111-4111-8111-111111111111','translation-owner@test.invalid'),
 ('22222222-2222-4222-8222-222222222222','translation-other@test.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select public.onboard('ko','en','Asia/Seoul','Test learner');
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
select public.onboard('ko','en','Asia/Seoul','Another learner');
reset role;

insert into public.translation_previews(id,user_id,source,answer,alternatives,target_language) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','커피 한 잔 주세요.',
  'Could I have a coffee, please?',array['Can I get a coffee, please?', 'I would like a cup of coffee, please.'],'en');

set local role authenticated;
select throws_ok($$select public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',gen_random_uuid(),1)$$,
  'P0002',null,'another account cannot save one of the choices');
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select throws_ok($$select public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',gen_random_uuid(),3)$$,
  'P0001','invalid_translation_choice','only supplied choices can be selected');
select lives_ok($$select public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',2)$$,
  'save the third choice');
select is((select answer from public.card_variants),'I would like a cup of coffee, please.','the card contains the selected answer');
select is((select count(*)::int from public.card_variants),1,'saving a preview creates one card');
select is((select registered from public.today_registration_status()),1,'only the selected card counts towards the quota');
select is(public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',2),
  (select id from public.card_variants),'a retried save returns the same card');
select throws_ok($$select public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',gen_random_uuid(),1)$$,
  'P0002',null,'a used preview cannot register a second choice');

select * from finish();
rollback;
