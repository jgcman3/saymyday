begin;
create extension if not exists pgtap with schema extensions;
select plan(8);
insert into auth.users(id,email) values('33333333-3333-4333-8333-333333333333','progress@test.invalid');
insert into public.profiles(id,source_language,target_language,timezone) values('33333333-3333-4333-8333-333333333333','ko','en','UTC');
insert into public.phrases(user_id,source) select '33333333-3333-4333-8333-333333333333','phrase '||i from generate_series(1,30) i;
insert into public.card_variants(phrase_id,user_id,target_language,answer,created_day)
select id,user_id,'en',source,'2026-11-01' from public.phrases where user_id='33333333-3333-4333-8333-333333333333';
do $$ declare c public.card_variants; d date; begin
  foreach d in array array['2026-11-02'::date,'2026-11-03'::date,'2026-11-09'::date] loop
    for c in select * from public.card_variants where user_id='33333333-3333-4333-8333-333333333333' loop
      insert into public.study_events(id,user_id,card_id,day,success,exposed) values(gen_random_uuid(),c.user_id,c.id,d,true,false);
    end loop;
  end loop;
end $$;
select is((select peak_remembered from public.language_progress where user_id='33333333-3333-4333-8333-333333333333'),30,'30 remembered unlocks first goal');
select is((select first_success from public.daily_progress where user_id='33333333-3333-4333-8333-333333333333' and day='2026-11-09'),30,'first success counted per card');
insert into public.study_events(id,user_id,card_id,day,success,exposed)
select gen_random_uuid(),user_id,id,'2026-11-09',false,false from public.card_variants where user_id='33333333-3333-4333-8333-333333333333';
select is((select count(*)::int from public.card_memory where user_id='33333333-3333-4333-8333-333333333333' and remembered),0,'later failure clears current memory');
select is((select first_success from public.daily_progress where user_id='33333333-3333-4333-8333-333333333333' and day='2026-11-09'),30,'later failure preserves daily success');
set local role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
select is(public.delete_cards(gen_random_uuid(),null,true),30,'whole collection deleted');
select is((select peak_remembered from public.language_progress),30,'goal history survives deletion');
select is((select count(*)::int from public.daily_progress),3,'streak days survive deletion');
select is((select sum(practiced)::int from public.daily_progress),90,'daily unique practiced counts survive deletion');
select * from finish();
rollback;
