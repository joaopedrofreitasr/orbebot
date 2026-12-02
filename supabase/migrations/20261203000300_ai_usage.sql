-- =============================================================================
-- 0003 · ai_usage: registro de toda chamada à API da Anthropic (CLAUDE.md §5)
-- =============================================================================
-- Só o servidor grava (service_role). O aluno lê o próprio uso (para o limite
-- diário aparecer na tela); o admin lê o da escola (painel de gasto).
-- Sem update/delete para ninguém além da service_role: o aluno não consegue
-- apagar o próprio uso para burlar o limite.

create table public.ai_usage (
  id                  bigint generated always as identity primary key,
  user_id             uuid references public.profiles (id) on delete set null,
  school_id           uuid not null references public.schools (id),
  feature             text not null check (feature in ('chat', 'lesson', 'flashcards', 'questions', 'material', 'moderation')),
  model               text not null,
  input_tokens        integer not null default 0 check (input_tokens >= 0),
  output_tokens       integer not null default 0 check (output_tokens >= 0),
  cache_read_tokens   integer not null default 0 check (cache_read_tokens >= 0),
  cache_write_tokens  integer not null default 0 check (cache_write_tokens >= 0),
  -- Custo estimado em dólares, calculado no servidor pela tabela de preços.
  cost_usd            numeric(12, 6) not null default 0 check (cost_usd >= 0),
  created_at          timestamptz not null default now()
);

-- Limite diário por aluno e painel por função/modelo.
create index ai_usage_user_created_idx on public.ai_usage (user_id, created_at desc);
create index ai_usage_school_created_idx on public.ai_usage (school_id, created_at desc);

alter table public.ai_usage enable row level security;

create policy "ai_usage: dono lê" on public.ai_usage
  for select to authenticated using (user_id = (select auth.uid()));

create policy "ai_usage: admin lê da escola" on public.ai_usage
  for select to authenticated
  using (public.is_admin() and school_id = public.current_school_id());
