begin;
create extension if not exists pgtap with schema extensions;
select plan(10);
insert into auth.users(id) values
  ('a1000000-0000-4000-8000-000000000001'), ('a1000000-0000-4000-8000-000000000002');
insert into public.profiles(id, source_language, target_language, timezone, friend_name)
select id, 'ko', 'en', 'Asia/Seoul', '테스트' from auth.users where id::text like 'a1000000-0000-4000-8000-00000000000_';
select ok(not has_function_privilege('anon','public.set_ai_consent(integer,boolean)','execute'),'anonymous users cannot grant consent');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select is((select ai_consent_version from public.profiles),null::int,'default denied');
select throws_ok('select public.set_ai_consent(2,true)','P0001','invalid_consent','wrong version');
select throws_ok('select public.set_ai_consent(1,null)','P0001','invalid_consent','no implicit grant');
select is((public.set_ai_consent(1,true)).ai_consent_version,1,'specific grant');
select ok((select ai_consented_at is not null from public.profiles),'server timestamps the grant');
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000002', true);
select is((select ai_consent_version from public.profiles),null::int,'account isolation');
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select is((public.set_ai_consent(1,false)).ai_consent_version,null::int,'revoke');
select ok((select ai_consented_at is null and ai_revoked_at is not null from public.profiles),'withdrawal recorded');
select ok((public.set_ai_consent(1,true)).ai_revoked_at is null,'allows fresh consent');
select * from finish();
rollback;
