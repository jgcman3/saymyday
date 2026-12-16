begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users(id, email) values
  ('efd00000-0000-4000-8000-000000000001', 'zh-source@test.invalid'),
  ('efd00000-0000-4000-8000-000000000002', 'zh-target@test.invalid');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'efd00000-0000-4000-8000-000000000001', true);
select is((public.complete_signup('zh', 'en', 'Asia/Shanghai', '小明')).source_language,
  'zh', 'Chinese can be the language a learner uses');
select set_config('request.jwt.claim.sub', 'efd00000-0000-4000-8000-000000000002', true);
select is((public.complete_signup('ko', 'zh', 'Asia/Seoul', '학습자')).target_language,
  'zh', 'Chinese can be the language a learner studies');

reset role;
insert into public.translation_previews(id, user_id, source, answer, target_language)
values ('efd00000-0000-4000-8000-000000000003', 'efd00000-0000-4000-8000-000000000002',
  '커피 한 잔 주세요.', '请给我一杯咖啡。', 'zh');
set local role authenticated;
select public.save_card('efd00000-0000-4000-8000-000000000003', gen_random_uuid());
select is((select answer from public.card_variants where target_language = 'zh'),
  '请给我一杯咖啡。', 'a Chinese answer can be saved and read back as a study card');

reset role;
select is(private.study_reminder_body('zh', 'en', '早上好。'), '“早上好。”用英语怎么说？',
  'a Chinese-language learner gets reminders in Chinese');
select is(private.study_reminder_body('ko', 'zh', '좋은 아침이에요.'), '“좋은 아침이에요.” 중국어로 어떻게 말할까요?',
  'a reminder names Chinese as the language being studied');

select * from finish();
rollback;
