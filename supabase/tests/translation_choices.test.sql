begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users(id,email) values
 ('11111111-1111-4111-8111-111111111111','translation-owner@test.invalid'),
 ('22222222-2222-4222-8222-222222222222','translation-other@test.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select public.complete_signup('ko','en','Asia/Seoul','Test learner');
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
select public.complete_signup('ko','en','Asia/Seoul','Another learner');
reset role;

insert into public.translation_previews(id,user_id,source,answer,alternatives,target_language) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','커피 한 잔 주세요.',
  'Could I have a coffee, please?',array['Can I get a coffee, please?', 'I would like a cup of coffee, please.'],'en'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','11111111-1111-4111-8111-111111111111','좋은 아침이에요.',
  'Good morning!',array['Morning!'],'en');
update public.translation_previews set choice_usage =
  '[{"tone":"정중한 주문"},{"tone":"가벼운 주문"},{"tone":"차분한 주문","description":"원하는 메뉴를 말해요."}]'
  where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
update public.translation_previews set choice_usage = '[{"tone":"아침 인사"},{"tone":"짧은 인사"}]'
  where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
insert into public.translation_previews(id,user_id,source,answer,target_language,expires_at) values
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','11111111-1111-4111-8111-111111111111','안녕하세요.',
  'Hello!','en',now() - interval '1 minute');

set local role authenticated;
select throws_ok($$select public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',gen_random_uuid(),1)$$,
  'P0002',null,'another account cannot save one of the choices');
select throws_ok($$select public.save_card('cccccccc-cccc-4ccc-8ccc-cccccccccccc',gen_random_uuid(),1,'Good morning, everyone!')$$,
  'P0002',null,'another account cannot save an edited answer from this preview');
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select throws_ok($$select public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',gen_random_uuid(),3)$$,
  'P0001','invalid_translation_choice','only supplied choices can be selected');
select lives_ok($$select public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',2)$$,
  'save the third choice');
select is((select answer from public.card_variants),'I would like a cup of coffee, please.','the card contains the selected answer');
select is((select answer_usage from public.card_variants),
  '{"tone":"차분한 주문","description":"원하는 메뉴를 말해요."}'::jsonb,'only the chosen explanation is saved');
select is((select count(*)::int from public.card_variants),1,'saving a preview creates one card');
select is((select registered from public.today_registration_status()),1,'only the selected card counts towards the quota');
select is(public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',2),
  (select id from public.card_variants),'a retried save returns the same card');
select throws_ok($$select public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',gen_random_uuid(),1)$$,
  'P0002',null,'a used preview cannot register a second choice');

select throws_ok($$select public.save_card('cccccccc-cccc-4ccc-8ccc-cccccccccccc',gen_random_uuid(),1,E' \t\n ')$$,
  'P0001','invalid_edited_answer','an edited answer cannot be only whitespace');
select throws_ok($$select public.save_card('cccccccc-cccc-4ccc-8ccc-cccccccccccc',gen_random_uuid(),1,repeat('a',501))$$,
  'P0001','invalid_edited_answer','an edited answer cannot exceed the card length limit');
select throws_ok($$select public.save_card('dddddddd-dddd-4ddd-8ddd-dddddddddddd',gen_random_uuid(),0,'Hi there!')$$,
  'P0002',null,'an expired preview cannot be used to save an edited answer');
select lives_ok($$select public.save_card('cccccccc-cccc-4ccc-8ccc-cccccccccccc','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',1,E'  Good morning, everyone!\n')$$,
  'save an edited translation from one of the choices');
select results_eq(
  $$select s.source,c.target_language,c.answer from public.card_variants c join public.phrases s on s.id = c.phrase_id where s.source = '좋은 아침이에요.'$$,
  $$values ('좋은 아침이에요.'::text,'en'::text,'Good morning, everyone!'::text)$$,
  'retain the source and language and save the trimmed edit as the answer');
select is(public.save_card('cccccccc-cccc-4ccc-8ccc-cccccccccccc','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',1,'Good morning, everyone!'),
  (select id from public.card_variants where answer = 'Good morning, everyone!'),'retrying the edited save returns the same card');
select is((select answer_usage from public.card_variants where answer = 'Good morning, everyone!'),
  null::jsonb,'editing the answer drops the explanation of the original suggestion');
select is((select registered from public.today_registration_status()),2,'the edited answer uses one registration');
select throws_ok($$select public.save_card('cccccccc-cccc-4ccc-8ccc-cccccccccccc',gen_random_uuid(),0,'Morning, everyone!')$$,
  'P0002',null,'a used preview cannot save another edited answer');

select * from finish();
rollback;
