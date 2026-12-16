begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
insert into auth.users(id,email) values('44444444-4444-4444-8444-444444444444','audio@test.invalid');
insert into public.profiles(id,source_language,target_language,timezone,friend_name) values('44444444-4444-4444-8444-444444444444','ko','en','UTC','Test learner');
insert into public.phrases(id,user_id,source) values('55555555-5555-4555-8555-555555555555','44444444-4444-4444-8444-444444444444','test');
insert into public.card_variants(id,phrase_id,user_id,target_language,answer,created_day)
values('66666666-6666-4666-8666-666666666666','55555555-5555-4555-8555-555555555555','44444444-4444-4444-8444-444444444444','en','test',current_date);
select public.claim_audio('44444444-4444-4444-8444-444444444444','66666666-6666-4666-8666-666666666666','77777777-7777-4777-8777-777777777777');
update public.media_assets set lease_until=now()-interval '1 second' where card_id='66666666-6666-4666-8666-666666666666';
select public.claim_audio('44444444-4444-4444-8444-444444444444','66666666-6666-4666-8666-666666666666','88888888-8888-4888-8888-888888888888');
select is((select count(*)::int from public.audio_cleanup where object_path like '%/77777777-7777-4777-8777-777777777777.mp3'),1,'superseded worker path remains queued');
select is((select count(*)::int from public.audio_cleanup where object_path like '%/77777777-7777-4777-8777-777777777777.wav'),1,'superseded WAV worker path remains queued');
select ok((select ready_at>=now()+interval '10 minutes' from public.audio_cleanup where object_path like '%/77777777-7777-4777-8777-777777777777.mp3'),'cleanup waits for in-flight worker');
delete from public.phrases where id='55555555-5555-4555-8555-555555555555';
select is((select count(*)::int from public.audio_cleanup where user_id='44444444-4444-4444-8444-444444444444'),4,'deletion retains both audio formats for both workers');
select * from finish();
rollback;
