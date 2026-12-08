create table public.speech_answers (
  card_id uuid not null references public.card_variants(id) on delete cascade,
  version text not null,
  expression text not null check (length(expression) <= 2000),
  primary key (card_id, version, expression)
);
alter table public.speech_answers enable row level security;
revoke all on public.speech_answers from public, anon, authenticated;
grant all on public.speech_answers to service_role;
