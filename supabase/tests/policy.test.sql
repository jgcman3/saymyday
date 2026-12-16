begin;
create extension if not exists pgtap with schema extensions;
select plan(12);
insert into auth.users(id,email) values
 ('11111111-1111-4111-8111-111111111111','one@test.invalid'),
 ('22222222-2222-4222-8222-222222222222','two@test.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select lives_ok($$select public.complete_signup('ko','en','Asia/Seoul','Test learner')$$,'onboard authenticated user');
select is((select daily_limit from public.today_registration_status()),5,'new account can register five sentences per day');
select lives_ok($$select public.complete_signup('ja','en','UTC','Test learner')$$,'repeated onboarding is idempotent');
select is((select source_language from public.profiles),'ko','source language stays immutable');
select throws_ok($$insert into public.phrases(user_id,source) values('11111111-1111-4111-8111-111111111111','bypass')$$,'42501',null,'cannot bypass save RPC');
reset role;
insert into public.translation_previews(id,user_id,source,answer,target_language) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','커피 주세요.','A coffee, please.','en');
set local role authenticated;
select lives_ok($$select public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$$,'save confirmed translation');
select is((select registered from public.today_registration_status()),1,'one save consumes one daily allowance');
select lives_ok($$select public.save_card('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$$,'retry is idempotent after preview consumption');
select is((select registered from public.today_registration_status()),1,'retry does not consume again');
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
select is((select count(*)::int from public.card_variants),0,'other user cannot read cards');
select is((select count(*)::int from public.profiles),0,'other user cannot read profile');
select throws_ok($$select public.claim_audio('11111111-1111-4111-8111-111111111111',gen_random_uuid(),gen_random_uuid())$$,'42501',null,'audio claim cannot be called by client');
select * from finish();
rollback;
