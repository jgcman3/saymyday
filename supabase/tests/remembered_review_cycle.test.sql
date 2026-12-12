begin;
select plan(6);

insert into auth.users(id,email) values ('f2100000-0000-4000-8000-000000000001','mastered-review@test.invalid');
insert into public.profiles(id,source_language,target_language,timezone,friend_name)
  values ('f2100000-0000-4000-8000-000000000001','ko','en','Asia/Seoul','Test learner');
insert into public.phrases(id,user_id,source)
  values ('f2200000-0000-4000-8000-000000000001','f2100000-0000-4000-8000-000000000001','오래 기억할 문장');
insert into public.card_variants(id,phrase_id,user_id,target_language,answer,created_day)
  values ('f2300000-0000-4000-8000-000000000001','f2200000-0000-4000-8000-000000000001','f2100000-0000-4000-8000-000000000001',
    'en','A sentence to remember.','2026-11-01');

insert into public.study_events(id,user_id,card_id,day,success,exposed,created_at)
  select gen_random_uuid(),c.user_id,c.id,c.created_day + step,true,false,(c.created_day + step)::timestamptz
  from public.card_variants c cross join unnest(array[0,2,6,13]) step
  where c.id = 'f2300000-0000-4000-8000-000000000001';
select public.settle_card_reviews_through('f2100000-0000-4000-8000-000000000001','2026-11-14');
select ok((select remembered and due_day = date '2026-12-29' from public.card_memory where card_id = 'f2300000-0000-4000-8000-000000000001'),
  'mastery schedules a review 45 days from the final milestone');

insert into public.study_events(id,user_id,card_id,day,success,exposed,created_at)
  select gen_random_uuid(),c.user_id,c.id,attempt.day,attempt.success,false,attempt.day::timestamptz
  from public.card_variants c cross join (values (date '2026-12-20',false), (date '2027-01-05',false), (date '2027-02-12',true)) attempt(day,success)
  where c.id = 'f2300000-0000-4000-8000-000000000001';
select public.settle_card_reviews_through('f2100000-0000-4000-8000-000000000001','2026-12-20');
select ok((select remembered and due_day = date '2026-12-29' from public.card_memory where card_id = 'f2300000-0000-4000-8000-000000000001'),
  'an early failure keeps the earned group and review date');
select public.settle_card_reviews_through('f2100000-0000-4000-8000-000000000001','2027-01-05');
select ok((select remembered and due_day = date '2027-02-12' from public.card_memory where card_id = 'f2300000-0000-4000-8000-000000000001'),
  'an overdue failure advances to the next date anchored to mastery');
select public.settle_card_reviews_through('f2100000-0000-4000-8000-000000000001','2027-02-12');
select ok((select remembered and due_day = date '2027-03-29' from public.card_memory where card_id = 'f2300000-0000-4000-8000-000000000001'),
  'a successful maintenance review keeps the schedule aligned');
select is((select success_days[4] from public.card_memory where card_id = 'f2300000-0000-4000-8000-000000000001'),
  date '2026-11-14', 'maintenance reviews preserve the mastery date');
delete from public.phrases where id = 'f2200000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.card_memory where card_id = 'f2300000-0000-4000-8000-000000000001'),0,
  'deleting a sentence removes its maintenance schedule');

select * from finish();
rollback;
