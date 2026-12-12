begin;
create extension if not exists pgtap with schema extensions;
select plan(17);
insert into auth.users(id,email) values('33333333-3333-4333-8333-333333333333','progress@test.invalid');
insert into public.profiles(id,source_language,target_language,timezone,friend_name) values('33333333-3333-4333-8333-333333333333','ko','en','UTC','Test learner');
insert into public.phrases(user_id,source) select '33333333-3333-4333-8333-333333333333','phrase '||i from generate_series(1,30) i;
insert into public.card_variants(phrase_id,user_id,target_language,answer,created_day)
select id,user_id,'en',source,'2026-11-01' from public.phrases where user_id='33333333-3333-4333-8333-333333333333';
insert into public.study_events(id,user_id,card_id,day,success,exposed)
select gen_random_uuid(),user_id,id,created_day,true,false from public.card_variants where user_id='33333333-3333-4333-8333-333333333333';
select is((select count(*)::int from public.card_memory where user_id='33333333-3333-4333-8333-333333333333'),0,'a saved attempt does not change the stage that day');
select public.settle_card_reviews_through('33333333-3333-4333-8333-333333333333','2026-11-01');
select is((select count(*)::int from public.card_memory where user_id='33333333-3333-4333-8333-333333333333' and due_day='2026-11-03'
  and success_days=array['2026-11-01'::date]),30,'settling an unaided success schedules day three from the study day');
do $$ declare c public.card_variants; d date; begin
  foreach d in array array['2026-11-02'::date,'2026-11-03'::date,'2026-11-07'::date,'2026-11-13'::date] loop
    for c in select * from public.card_variants where user_id='33333333-3333-4333-8333-333333333333' loop
      insert into public.study_events(id,user_id,card_id,day,success,exposed)
        values(gen_random_uuid(),c.user_id,c.id,d,true,d in ('2026-11-02','2026-11-13'));
    end loop;
  end loop;
end $$;
select public.settle_card_reviews_through('33333333-3333-4333-8333-333333333333','2026-11-13');
select is((select count(*)::int from public.card_memory where user_id='33333333-3333-4333-8333-333333333333' and due_day='2026-11-14'
  and success_days=array['2026-11-01'::date,'2026-11-03'::date,'2026-11-07'::date]),30,'only scheduled successes advance to the day-fourteen stage');
select is((select count(*)::int from public.card_memory where user_id='33333333-3333-4333-8333-333333333333' and remembered),0,'early success cannot complete day fourteen');
insert into public.study_events(id,user_id,card_id,day,success,exposed,spoken,created_at)
select gen_random_uuid(),user_id,id,'2026-11-14',answer<>'phrase 4',answer in ('phrase 2','phrase 3'),answer='phrase 3','2026-11-14 08:00Z'
  from public.card_variants where user_id='33333333-3333-4333-8333-333333333333';
select is(coalesce((select peak_remembered from public.language_progress where user_id='33333333-3333-4333-8333-333333333333'),0),0,'an unsettled day-fourteen success cannot unlock a goal');
insert into public.study_events(id,user_id,card_id,day,success,exposed,spoken,created_at)
select gen_random_uuid(),user_id,id,'2026-11-14',answer in ('phrase 1','phrase 2','phrase 3','phrase 4'),
  answer in ('phrase 1','phrase 2','phrase 3'),answer='phrase 3','2026-11-14 17:00Z'
  from public.card_variants where user_id='33333333-3333-4333-8333-333333333333';
select is((select practiced from public.daily_progress where user_id='33333333-3333-4333-8333-333333333333' and day='2026-11-14'),30,'multiple attempts count as one practiced sentence');
select public.settle_card_reviews_through('33333333-3333-4333-8333-333333333333','2026-11-14');
select is((select count(*)::int from public.card_memory where user_id='33333333-3333-4333-8333-333333333333' and due_day='2026-11-15' and success_days='{}'),26,'a final failure returns a sentence to daily review on the next day');
select is((select array_agg(c.answer order by c.answer) from public.card_memory m join public.card_variants c on c.id=m.card_id
  where m.user_id='33333333-3333-4333-8333-333333333333' and m.due_day='2026-11-15' and cardinality(m.success_days)=3),
  array['phrase 2','phrase 3','phrase 4'],'answer reveals and recovering after a miss keep the same stage due tomorrow');
select is((select array_agg(c.answer) from public.card_memory m join public.card_variants c on c.id=m.card_id
  where m.user_id='33333333-3333-4333-8333-333333333333' and m.remembered and m.success_days[4]='2026-11-14'),
  array['phrase 1'],'only a first unaided success followed by a final success counts as remembered');
select is((select peak_remembered from public.language_progress where user_id='33333333-3333-4333-8333-333333333333'),1,'only an eligible remembered sentence contributes to the goal');

insert into public.study_events(id,user_id,card_id,day,success,exposed)
select gen_random_uuid(),user_id,id,'2026-11-15',true,false from public.card_variants where user_id='33333333-3333-4333-8333-333333333333';
select public.settle_card_reviews_through('33333333-3333-4333-8333-333333333333','2026-11-15');
select is((select peak_remembered from public.language_progress where user_id='33333333-3333-4333-8333-333333333333'),4,'sentences still in the day-fourteen stage graduate after an unaided first success the next day');
select is((select count(*)::int from public.card_memory where user_id='33333333-3333-4333-8333-333333333333' and due_day='2026-11-17'
  and success_days=array['2026-11-15'::date]),26,'the first unaided success from daily review starts a new cycle');
insert into public.study_events(id,user_id,card_id,day,success,exposed)
select gen_random_uuid(),c.user_id,c.id,d.day,true,false
  from public.card_variants c cross join unnest(array['2026-11-17'::date,'2026-11-21'::date,'2026-11-28'::date]) d(day)
  where c.user_id='33333333-3333-4333-8333-333333333333';

set local role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
select is(public.settle_card_reviews(),30,'settled successes on day fourteen unlock the first goal');
select is(public.delete_cards(gen_random_uuid(),null,true),30,'whole collection deleted');
select is((select peak_remembered from public.language_progress),30,'goal history survives deletion');
select is((select count(*)::int from public.daily_progress),10,'streak days survive deletion');
select is((select sum(practiced)::int from public.daily_progress),300,'daily unique practiced counts survive deletion');
select * from finish();
rollback;
