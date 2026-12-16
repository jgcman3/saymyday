begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users(id, email) values
  ('e3000000-0000-4000-8000-000000000001', 'nickname-chosen@test.invalid'),
  ('e3000000-0000-4000-8000-000000000002', 'nickname-invalid@test.invalid');

select ok(not has_function_privilege('anon', 'public.complete_signup(text,text,text,text,text,uuid)', 'execute'), 'onboarding with a nickname requires authentication');
select ok(to_regprocedure('public.onboard(text,text,text)') is null, 'there is no onboarding endpoint that generates a nickname');
select ok(not has_function_privilege('anon', 'public.onboard(text,text,text,text,boolean,text,uuid)', 'execute'), 'onboarding from build 18 requires authentication');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e3000000-0000-4000-8000-000000000001', true);
select is((public.complete_signup('ko','en','Asia/Seoul','  하늘  ')).friend_name, '하늘', 'onboarding stores the trimmed nickname');
select is((public.complete_signup('ja','en','UTC','다른 이름')).friend_name, '하늘', 'retrying onboarding preserves the original nickname');
select is((public.onboard('ko','en','Asia/Seoul','다른 이름',true)).friend_name, '하늘', 'onboarding from build 18 preserves the same profile');
select is((select signup_remaining from public.profiles), 30, 'nickname setup includes the signup allowance');

select set_config('request.jwt.claim.sub', 'e3000000-0000-4000-8000-000000000002', true);
select throws_ok($$select public.complete_signup('ko','en','UTC','   ')$$, 'P0001', 'invalid_friend_name', 'new onboarding rejects blank nicknames');
select is_empty($$select id from public.profiles$$, 'a failed nickname validation does not create a profile');

select * from finish();
rollback;
