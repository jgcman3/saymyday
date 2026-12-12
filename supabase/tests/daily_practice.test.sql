begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users(id,email) values('1ef47eb4-ec49-4350-9518-b57c49d3f40f','daily-practice@test.invalid');
insert into public.profiles(id,source_language,target_language,timezone,friend_name)
values('1ef47eb4-ec49-4350-9518-b57c49d3f40f','ko','en','UTC','Test learner');
insert into public.phrases(user_id,source) values
  ('1ef47eb4-ec49-4350-9518-b57c49d3f40f','retry'),
  ('1ef47eb4-ec49-4350-9518-b57c49d3f40f','new'),
  ('1ef47eb4-ec49-4350-9518-b57c49d3f40f','revealed');
insert into public.card_variants(phrase_id,user_id,target_language,answer,created_day)
select id,user_id,'en',source,case when source='new' then '2026-12-02'::date else '2026-12-01'::date end
from public.phrases where user_id='1ef47eb4-ec49-4350-9518-b57c49d3f40f';

insert into public.study_events(id,user_id,card_id,day,success,exposed)
select gen_random_uuid(),user_id,id,'2026-12-02',false,false
from public.card_variants where user_id='1ef47eb4-ec49-4350-9518-b57c49d3f40f' and answer='retry';
select is((select practiced from public.daily_progress where user_id='1ef47eb4-ec49-4350-9518-b57c49d3f40f' and day='2026-12-02'),1,'a failed attempt still counts as practice');

insert into public.study_events(id,user_id,card_id,day,success,exposed)
select gen_random_uuid(),user_id,id,'2026-12-02',outcome.success,false
from public.card_variants cross join (values (true),(false)) as outcome(success)
where user_id='1ef47eb4-ec49-4350-9518-b57c49d3f40f' and answer='retry';
select is((select practiced from public.daily_progress where user_id='1ef47eb4-ec49-4350-9518-b57c49d3f40f' and day='2026-12-02'),1,'repeated attempts count as one practiced sentence');

insert into public.study_events(id,user_id,card_id,day,success,exposed)
select gen_random_uuid(),user_id,id,'2026-12-02',outcome.success,false
from public.card_variants cross join (values (true),(false)) as outcome(success)
where user_id='1ef47eb4-ec49-4350-9518-b57c49d3f40f' and answer='new';
select is((select practiced from public.daily_progress where user_id='1ef47eb4-ec49-4350-9518-b57c49d3f40f' and day='2026-12-02'),2,'a sentence counts as practiced on its creation day');

insert into public.study_events(id,user_id,card_id,day,success,exposed)
select gen_random_uuid(),user_id,id,'2026-12-02',true,true
from public.card_variants where user_id='1ef47eb4-ec49-4350-9518-b57c49d3f40f' and answer='revealed';
select is((select practiced from public.daily_progress where user_id='1ef47eb4-ec49-4350-9518-b57c49d3f40f' and day='2026-12-02'),3,'viewing the answer first still counts as practice');

insert into public.study_events(id,user_id,card_id,day,success,exposed)
select gen_random_uuid(),user_id,id,'2026-12-03',true,false
from public.card_variants where user_id='1ef47eb4-ec49-4350-9518-b57c49d3f40f' and answer='retry';
select is((select practiced from public.daily_progress where user_id='1ef47eb4-ec49-4350-9518-b57c49d3f40f' and day='2026-12-03'),1,'a later day counts a sentence separately');

set local role authenticated;
select set_config('request.jwt.claim.sub','1ef47eb4-ec49-4350-9518-b57c49d3f40f',true);
select is(public.delete_cards(gen_random_uuid(),null,true),3,'the practiced sentences can be deleted');
select is((select sum(practiced)::int from public.daily_progress),4,'deletion preserves daily practice history');
select * from finish();
rollback;
