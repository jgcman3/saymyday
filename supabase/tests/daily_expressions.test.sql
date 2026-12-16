begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

select cmp_ok((select count(*) from public.daily_expressions), '>=', 2000::bigint, 'the initial catalog is loaded');
select ok(not exists (
  select from public.daily_expressions e
  cross join unnest(array['ko','en','ja','zh','ar']) lang
  where nullif(btrim(public.daily_expression_usage(e.guide_code, lang)->>'description'), '') is null
), 'every catalog expression has guidance in all five source languages');
select is((select guide_code from public.daily_expressions where slug = 'lend-a-hand-01-01'),
  'borrow', 'short loans have a guide about borrowing');

insert into auth.users(id,email) values
 ('11111111-1111-4111-8111-111111111111','expressions-one@test.invalid'),
 ('22222222-2222-4222-8222-222222222222','expressions-two@test.invalid');
update public.daily_expressions set active = false;
insert into public.daily_expressions(slug, topic, ko, en, ja, zh, ar, guide_code)
select 'fixture-' || n, 'topic-' || n, '연습 ' || n, 'Practice ' || n, '練習 ' || n, '练习 ' || n, 'تدريب ' || n, 'borrow'
from generate_series(1, 12) n;

select is(
  (select array[public.daily_expression_text(e,'ko'),public.daily_expression_text(e,'en'),
    public.daily_expression_text(e,'ja'),public.daily_expression_text(e,'zh'),public.daily_expression_text(e,'ar')]
    from public.daily_expressions e where e.slug = 'fixture-1'),
  array['연습 1','Practice 1','練習 1','练习 1','تدريب 1'],
  'catalog lookup resolves each language from the same expression'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select public.complete_signup('ko','en','Etc/GMT+12','Second learner');
reset role;
with originals as (
  insert into public.phrases(user_id, source) values
    ('22222222-2222-4222-8222-222222222222', '연습 1'),
    ('22222222-2222-4222-8222-222222222222', '이메일은 learner@test.invalid예요.')
  returning id, user_id
), cards as (
  insert into public.card_variants(phrase_id, user_id, target_language, answer, created_day)
    select id, user_id, 'en', 'Private fixture wording', (now() at time zone 'Etc/GMT+12')::date
    from originals
  returning id, user_id, created_day
)
insert into public.quota_ledger(request_id, user_id, card_id, day, bucket)
  select gen_random_uuid(), user_id, id, created_day, 'daily' from cards;

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select public.complete_signup('ko','en','Pacific/Kiritimati','First learner');
select set_config('test.expression_offer', public.today_expressions()::text, true);
select is(jsonb_array_length(current_setting('test.expression_offer')::jsonb->'expressions'), 10, 'offer ten expressions when enough are available');
select is(current_setting('test.expression_offer')::jsonb->>'day', (now() at time zone 'Pacific/Kiritimati')::date::text, 'use the learner date');
select is(current_setting('test.expression_offer')::jsonb->>'firstView', 'true', 'mark the first request of the local day');
select is(public.today_expressions()->>'firstView', 'false', 'reopening Home is not the first visit');
select is(public.today_expressions()->'expressions', current_setting('test.expression_offer')::jsonb->'expressions', 'keep the choices available for the day');
select ok(current_setting('test.expression_offer')::jsonb->'expressions'->0->>'answer' like 'Practice %', 'the offer includes the learner’s translation for flipping');
select ok(not exists (
  select 1 from jsonb_array_elements(current_setting('test.expression_offer')::jsonb->'expressions') cards(card)
  where card->>'source' not like '연습 %' or card->>'answer' not like 'Practice %'
), 'a matched or unrelated private registration cannot supply recommendation text');
select is((select array_agg(key order by key)
  from jsonb_object_keys(current_setting('test.expression_offer')::jsonb->'expressions'->0) as keys(key)),
  array['answer','id','source','status','usage'], 'a recommendation contains no information about other learners');
select is(current_setting('test.expression_offer')::jsonb#>>'{expressions,0,usage,description}',
  '잠깐만 쓸 거라고 덧붙여 빌리는 부담을 줄여요.', 'guidance follows source language, not target language');
select throws_ok($$select * from public.daily_expression_guides$$, '42501', null, 'guide catalog is not publicly readable');
select throws_ok($$update public.daily_expressions set active = false$$, '42501', null, 'learners cannot edit the catalog');
select throws_ok($$select public.save_daily_expressions((now() at time zone 'Pacific/Kiritimati')::date,'en',array[-1]::bigint[])$$,
  'P0001', 'daily_expressions_changed', 'a learner can only save an offered expression');
select throws_ok($$select public.save_daily_expressions((now() at time zone 'Pacific/Kiritimati')::date,'en',array[1,2,3,4,5,6,7,8,9,10,11]::bigint[])$$,
  'P0001', 'invalid_expression_selection', 'cannot submit more choices than the day’s offer');

select set_config('test.expression_ids', (
  select array_agg((choice->>'id')::bigint)::text from jsonb_array_elements(current_setting('test.expression_offer')::jsonb->'expressions') as x(choice)
), true);
select is(jsonb_array_length(jsonb_path_query_array(public.save_daily_expressions((now() at time zone 'Pacific/Kiritimati')::date,'en',
    (current_setting('test.expression_ids')::bigint[])[1:1]), '$.expressions[*] ? (@.status == "saved")')), 1, 'save one expression independently of the others');
select is(jsonb_array_length(jsonb_path_query_array(public.save_daily_expressions((now() at time zone 'Pacific/Kiritimati')::date,'en',
    current_setting('test.expression_ids')::bigint[]), '$.expressions[*] ? (@.status == "saved")')), 10, 'the learner can save all expressions across multiple requests');
select is(jsonb_array_length(jsonb_path_query_array(public.save_daily_expressions((now() at time zone 'Pacific/Kiritimati')::date,'en',
    current_setting('test.expression_ids')::bigint[]), '$.expressions[*] ? (@.status == "saved")')), 10, 'retries return saved state without creating duplicates');
select throws_ok($$select public.save_daily_expressions((now() at time zone 'Pacific/Kiritimati')::date - 1,'en',
    current_setting('test.expression_ids')::bigint[])$$, 'P0001', 'daily_expressions_changed', 'a request from the previous day cannot save cards today');
select is(jsonb_array_length(public.today_expressions()->'expressions'), 10, 'all offered cards can still be flipped after saving');
select is((select registered from public.today_registration_status()), 0, 'the normal registration balance is independent');
select is((select registered from public.today_learning_status()), 10, 'offered expressions count toward the learning goal');
select is((select count(*)::int from public.card_variants c join public.phrases p on p.id=c.phrase_id
    where p.source like '연습 %' and c.target_language = 'en' and c.answer like 'Practice %'), 10, 'save ready-to-review cards with the catalog text');
select is((select count(*)::int from public.card_variants where answer_usage = current_setting('test.expression_offer')::jsonb#>'{expressions,0,usage}'),
  10, 'all saved cards retain the same guidance as the original offer');
select lives_ok($$select public.expose_answer((select id from public.card_variants limit 1))$$, 'the same practice APIs accept catalog cards');
select is((select count(card_id)::int from public.daily_expression_saves), 10, 'saved cards can be linked to shared audio');

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select is((select count(card_id)::int from public.daily_expression_saves), 0, 'cannot read another account’s audio links');
select is(public.today_expressions()->>'day', (now() at time zone 'Etc/GMT+12')::date::text, 'accounts get their own local day');

select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select public.delete_cards(gen_random_uuid(), (select card_id from public.daily_expression_saves order by card_id limit 1), false);
select is(jsonb_array_length(jsonb_path_query_array(public.today_expressions(), '$.expressions[*] ? (@.status == "removed")')),
  1, 'a deleted selection is marked while remaining readable that day');
select is(jsonb_array_length(jsonb_path_query_array(public.today_expressions(), '$.expressions[*] ? (@.status == "saved")')),
  9, 'the other saved selections stay visible that day');
reset role;
update public.daily_expression_offers set day = day - 1 where user_id = auth.uid();
update public.daily_expressions set active = id = any(current_setting('test.expression_ids')::bigint[]);
insert into public.daily_expressions(slug, topic, ko, en, ja, zh, ar)
select 'alias-fixture', 'extra', e.ko, 'Another translation.', e.ja, e.zh, e.ar
from public.daily_expression_saves s
join public.daily_expressions e on e.id = s.expression_id
where s.user_id = auth.uid() and s.card_id is null;
insert into public.daily_expressions(slug, topic, ko, en, ja, zh, ar)
values ('new-fixture', 'extra', '새 표현이에요.', 'A new expression.', '新しい表現です。', '这是一条新表达。', 'هذه عبارة جديدة.');

set local role authenticated;
select is(public.today_expressions()->'expressions'->0->>'source', '새 표현이에요.', 'admin additions enter a fresh offer');
select is(jsonb_array_length(public.today_expressions()->'expressions'), 1, 'saved expressions and catalog entries with the same source stay out of the next day’s offer');
select throws_ok($$select public.claim_daily_expression_audio(repeat('a',64),gen_random_uuid())$$, '42501', null, 'only the server can claim shared audio');

reset role;
set local role service_role;
select public.claim_daily_expression_audio(repeat('a',64),'33333333-3333-4333-8333-333333333333');
select is((public.claim_daily_expression_audio(repeat('a',64),'44444444-4444-4444-8444-444444444444')).lease_id,
  '33333333-3333-4333-8333-333333333333'::uuid, 'a concurrent listener uses the same audio lease');
select is((select object_path from public.daily_expression_audio where cache_key = repeat('a',64)), null, 'the lease starts without synthesized audio');
update public.daily_expression_audio set object_path = 'daily-expressions/example.mp3', play_requests = 1 where cache_key = repeat('a',64);
select is((public.claim_daily_expression_audio(repeat('a',64),gen_random_uuid())).object_path,
  'daily-expressions/example.mp3', 'a later listener gets the same file');
select is((select play_requests from public.daily_expression_audio where cache_key = repeat('a',64)), 2::bigint, 'count requests for existing audio');

select * from finish();
rollback;
