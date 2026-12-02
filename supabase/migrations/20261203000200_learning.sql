-- =============================================================================
-- 0002 · Estudo: trilha, chat, aulas, sessões, flashcards, questões, materiais
-- =============================================================================
-- Padrão das tabelas do aluno:
--   user_id  default auth.uid()                -> dono
--   school_id default public.current_school_id()
--   Políticas: o dono lê/escreve o que é dele; insert/update exigem que
--   user_id seja o próprio e school_id seja a própria escola.
-- Tabelas filhas (cards, messages, questions...) repetem user_id e usam FK
-- composta (pai_id, user_id) -> pai(id, user_id). Assim é impossível gravar um
-- item dentro do baralho/conversa/conjunto de outro aluno, mesmo sabendo o id.

-- ---------------------------------------------------------------------------
-- topics: trilha fixa (MVP: Álgebra). Leitura para a escola; escrita só pelo
-- painel do Supabase / seed (service_role).
-- ---------------------------------------------------------------------------
create table public.topics (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools (id),
  track       text not null default 'algebra' check (track ~ '^[a-z0-9-]{2,40}$'),
  slug        text not null check (slug ~ '^[a-z0-9-]{2,60}$'),
  title       text not null check (char_length(title) between 1 and 120),
  position    smallint not null default 0,
  created_at  timestamptz not null default now(),
  unique (school_id, track, slug)
);

alter table public.topics enable row level security;

create policy "topics: escola lê"
  on public.topics for select to authenticated
  using (school_id = public.current_school_id());


-- ---------------------------------------------------------------------------
-- conversations / messages (chat)
-- ---------------------------------------------------------------------------
create table public.conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  school_id   uuid not null default public.current_school_id() references public.schools (id),
  title       text check (char_length(title) <= 120),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id)
);

create index conversations_user_updated_idx on public.conversations (user_id, updated_at desc);

create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

create table public.messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null,
  user_id          uuid not null default auth.uid(),
  school_id        uuid not null default public.current_school_id() references public.schools (id),
  role             text not null check (role in ('user', 'assistant')),
  content          text not null check (char_length(content) <= 20000),
  -- Preenchidos nas respostas do Orbe.
  model            text,
  input_tokens     integer check (input_tokens >= 0),
  output_tokens    integer check (output_tokens >= 0),
  created_at       timestamptz not null default now(),
  foreign key (conversation_id, user_id)
    references public.conversations (id, user_id) on delete cascade
);

create index messages_conversation_created_idx on public.messages (conversation_id, created_at);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

create policy "conversations: dono lê" on public.conversations
  for select to authenticated using (user_id = (select auth.uid()));
create policy "conversations: dono cria" on public.conversations
  for insert to authenticated
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());
create policy "conversations: dono atualiza" on public.conversations
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());
create policy "conversations: dono apaga" on public.conversations
  for delete to authenticated using (user_id = (select auth.uid()));

-- Mensagens: histórico; sem update. Apagam junto com a conversa.
create policy "messages: dono lê" on public.messages
  for select to authenticated using (user_id = (select auth.uid()));
create policy "messages: dono cria" on public.messages
  for insert to authenticated
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());

-- ---------------------------------------------------------------------------
-- lessons: aulas de CADA aluno (cada um tem o próprio Orbe; nada é
-- compartilhado). Funciona também como cache: o mesmo pedido do mesmo aluno
-- não é gerado de novo.
-- Só o servidor grava (depois de validar com Zod e conferir com mathjs);
-- o aluno lê só as próprias aulas verificadas.
-- ---------------------------------------------------------------------------
create table public.lessons (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  school_id     uuid not null references public.schools (id),
  -- sha256 do pedido normalizado. Chave do cache (por aluno).
  request_hash  text not null check (request_hash ~ '^[a-f0-9]{64}$'),
  -- O que o aluno pediu ("me explica Bhaskara").
  request       text not null check (char_length(request) between 1 and 500),
  -- Título devolvido no roteiro (ex.: "Equação do 2º grau").
  title         text not null check (char_length(title) between 1 and 200),
  topic_id      uuid references public.topics (id) on delete set null,
  script        jsonb not null,
  verified      boolean not null default false,
  model         text not null,
  created_at    timestamptz not null default now(),
  unique (user_id, request_hash),
  unique (id, user_id)
);

create index lessons_user_created_idx on public.lessons (user_id, created_at desc);

alter table public.lessons enable row level security;

create policy "lessons: dono lê as próprias aulas verificadas" on public.lessons
  for select to authenticated
  using (user_id = (select auth.uid()) and verified);

-- O aluno pode apagar as próprias aulas.
create policy "lessons: dono apaga" on public.lessons
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- study_sessions: tempo de estudo e "continuar de onde parou"
-- ---------------------------------------------------------------------------
create table public.study_sessions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  school_id         uuid not null default public.current_school_id() references public.schools (id),
  kind              text not null check (kind in ('lesson', 'chat', 'flashcards', 'questions', 'materials')),
  lesson_id         uuid,
  topic_id          uuid references public.topics (id) on delete set null,
  -- Último passo visto na aula (para retomar).
  last_step         integer check (last_step >= 0),
  started_at        timestamptz not null default now(),
  ended_at          timestamptz,
  duration_seconds  integer not null default 0 check (duration_seconds between 0 and 86400),
  -- A aula precisa ser do próprio aluno. Se a aula for apagada, só lesson_id vira null.
  foreign key (lesson_id, user_id)
    references public.lessons (id, user_id) on delete set null (lesson_id)
);

create index study_sessions_user_started_idx on public.study_sessions (user_id, started_at desc);

alter table public.study_sessions enable row level security;

create policy "study_sessions: dono lê" on public.study_sessions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "study_sessions: dono cria" on public.study_sessions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());
create policy "study_sessions: dono atualiza" on public.study_sessions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());

-- ---------------------------------------------------------------------------
-- decks / cards / card_states / reviews (flashcards + SM-2)
-- ---------------------------------------------------------------------------
create table public.decks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  school_id    uuid not null default public.current_school_id() references public.schools (id),
  title        text not null check (char_length(title) between 1 and 120),
  topic_id     uuid references public.topics (id) on delete set null,
  -- De onde o baralho veio.
  source_kind  text not null default 'topic' check (source_kind in ('topic', 'lesson', 'conversation', 'question', 'manual')),
  source_id    uuid,
  created_at   timestamptz not null default now(),
  unique (id, user_id)
);

create table public.cards (
  id          uuid primary key default gen_random_uuid(),
  deck_id     uuid not null,
  user_id     uuid not null default auth.uid(),
  school_id   uuid not null default public.current_school_id() references public.schools (id),
  front       text not null check (char_length(front) between 1 and 2000),
  back        text not null check (char_length(back) between 1 and 4000),
  position    smallint not null default 0,
  created_at  timestamptz not null default now(),
  unique (id, user_id),
  foreign key (deck_id, user_id) references public.decks (id, user_id) on delete cascade
);

create index cards_deck_idx on public.cards (deck_id, position);

-- Estado de repetição espaçada por aluno e cartão.
create table public.card_states (
  card_id        uuid not null,
  user_id        uuid not null default auth.uid(),
  school_id      uuid not null default public.current_school_id() references public.schools (id),
  ease           numeric(4, 2) not null default 2.50 check (ease between 1.30 and 5.00),
  interval_days  integer not null default 0 check (interval_days >= 0),
  due_at         timestamptz not null default now(),
  reps           integer not null default 0 check (reps >= 0),
  lapses         integer not null default 0 check (lapses >= 0),
  updated_at     timestamptz not null default now(),
  primary key (card_id, user_id),
  foreign key (card_id, user_id) references public.cards (id, user_id) on delete cascade
);

-- "Para hoje": cartões vencidos do aluno.
create index card_states_user_due_idx on public.card_states (user_id, due_at);

create trigger card_states_set_updated_at
  before update on public.card_states
  for each row execute function public.set_updated_at();

create table public.reviews (
  id             uuid primary key default gen_random_uuid(),
  card_id        uuid not null,
  user_id        uuid not null default auth.uid(),
  school_id      uuid not null default public.current_school_id() references public.schools (id),
  rating         text not null check (rating in ('again', 'hard', 'good', 'easy')),
  interval_days  integer check (interval_days >= 0),
  reviewed_at    timestamptz not null default now(),
  foreign key (card_id, user_id) references public.cards (id, user_id) on delete cascade
);

create index reviews_user_reviewed_idx on public.reviews (user_id, reviewed_at desc);

alter table public.decks enable row level security;
alter table public.cards enable row level security;
alter table public.card_states enable row level security;
alter table public.reviews enable row level security;

create policy "decks: dono lê" on public.decks
  for select to authenticated using (user_id = (select auth.uid()));
create policy "decks: dono cria" on public.decks
  for insert to authenticated
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());
create policy "decks: dono atualiza" on public.decks
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());
create policy "decks: dono apaga" on public.decks
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "cards: dono lê" on public.cards
  for select to authenticated using (user_id = (select auth.uid()));
create policy "cards: dono cria" on public.cards
  for insert to authenticated
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());
create policy "cards: dono atualiza" on public.cards
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());
create policy "cards: dono apaga" on public.cards
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "card_states: dono lê" on public.card_states
  for select to authenticated using (user_id = (select auth.uid()));
create policy "card_states: dono cria" on public.card_states
  for insert to authenticated
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());
create policy "card_states: dono atualiza" on public.card_states
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());

-- Revisões: histórico; só cria e lê.
create policy "reviews: dono lê" on public.reviews
  for select to authenticated using (user_id = (select auth.uid()));
create policy "reviews: dono cria" on public.reviews
  for insert to authenticated
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());

-- ---------------------------------------------------------------------------
-- question_sets / questions / attempts
-- ---------------------------------------------------------------------------
create table public.question_sets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  school_id   uuid not null default public.current_school_id() references public.schools (id),
  topic_id    uuid references public.topics (id) on delete set null,
  topic       text not null check (char_length(topic) between 1 and 200),
  level       text not null check (level in ('easy', 'medium', 'hard')),
  created_at  timestamptz not null default now(),
  unique (id, user_id)
);

create table public.questions (
  id             uuid primary key default gen_random_uuid(),
  set_id         uuid not null,
  user_id        uuid not null default auth.uid(),
  school_id      uuid not null default public.current_school_id() references public.schools (id),
  position       smallint not null default 0,
  statement      text not null check (char_length(statement) between 1 and 4000),
  -- Alternativas: array JSON de 2 a 6 textos.
  options        jsonb not null check (
                   jsonb_typeof(options) = 'array'
                   and jsonb_array_length(options) between 2 and 6
                 ),
  correct_index  smallint not null check (correct_index between 0 and 5),
  explanation    text not null check (char_length(explanation) between 1 and 8000),
  topic_id       uuid references public.topics (id) on delete set null,
  verified       boolean not null default false,
  created_at     timestamptz not null default now(),
  unique (id, user_id),
  check (correct_index < jsonb_array_length(options)),
  foreign key (set_id, user_id) references public.question_sets (id, user_id) on delete cascade
);

create index questions_set_idx on public.questions (set_id, position);

create table public.attempts (
  id           uuid primary key default gen_random_uuid(),
  question_id  uuid not null,
  user_id      uuid not null default auth.uid(),
  school_id    uuid not null default public.current_school_id() references public.schools (id),
  answer       smallint not null check (answer between 0 and 5),
  -- Calculado pelo banco (gatilho abaixo); o cliente não decide se acertou.
  is_correct   boolean not null default false,
  time_ms      integer check (time_ms between 0 and 86400000),
  created_at   timestamptz not null default now(),
  foreign key (question_id, user_id) references public.questions (id, user_id) on delete cascade
);

create index attempts_user_created_idx on public.attempts (user_id, created_at desc);

create or replace function public.attempts_set_is_correct()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select (q.correct_index = new.answer) into new.is_correct
  from public.questions q
  where q.id = new.question_id;
  new.is_correct := coalesce(new.is_correct, false);
  return new;
end;
$$;

create trigger attempts_set_is_correct
  before insert on public.attempts
  for each row execute function public.attempts_set_is_correct();

alter table public.question_sets enable row level security;
alter table public.questions enable row level security;
alter table public.attempts enable row level security;

create policy "question_sets: dono lê" on public.question_sets
  for select to authenticated using (user_id = (select auth.uid()));
create policy "question_sets: dono cria" on public.question_sets
  for insert to authenticated
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());
create policy "question_sets: dono apaga" on public.question_sets
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "questions: dono lê" on public.questions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "questions: dono cria" on public.questions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());

-- Tentativas: histórico; só cria e lê.
create policy "attempts: dono lê" on public.attempts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "attempts: dono cria" on public.attempts
  for insert to authenticated
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());

-- ---------------------------------------------------------------------------
-- topic_mastery: VIEW calculada a partir de attempts (não é tabela).
-- security_invoker = true: respeita a RLS de attempts/questions, então cada
-- aluno só vê o próprio domínio.
-- ---------------------------------------------------------------------------
create view public.topic_mastery
with (security_invoker = true)
as
select
  a.user_id,
  q.topic_id,
  count(*)::integer                                   as attempts,
  count(*) filter (where a.is_correct)::integer       as correct,
  round(100.0 * count(*) filter (where a.is_correct) / count(*))::integer as mastery_percent,
  max(a.created_at)                                   as last_attempt_at
from public.attempts a
join public.questions q on q.id = a.question_id
where q.topic_id is not null
group by a.user_id, q.topic_id;

-- ---------------------------------------------------------------------------
-- materials: resumos, listas e mapas. Aluno cria rascunho; a publicação
-- (etiqueta "Revisado") é feita pelo dono da plataforma no painel do Supabase.
-- ---------------------------------------------------------------------------
create table public.materials (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  school_id    uuid not null default public.current_school_id() references public.schools (id),
  kind         text not null check (kind in ('summary', 'exercise_list', 'topic_map')),
  topic_id     uuid references public.topics (id) on delete set null,
  topic        text not null check (char_length(topic) between 1 and 200),
  grade        smallint check (grade between 1 and 3),
  content      jsonb not null,
  status       text not null default 'draft' check (status in ('draft', 'published')),
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index materials_user_created_idx on public.materials (user_id, created_at desc);
-- Fila de revisão no painel do Supabase.
create index materials_status_created_idx on public.materials (status, created_at);

create trigger materials_set_updated_at
  before update on public.materials
  for each row execute function public.set_updated_at();

alter table public.materials enable row level security;

create policy "materials: dono lê" on public.materials
  for select to authenticated using (user_id = (select auth.uid()));
-- O aluno só cria rascunho (não consegue se autopublicar).
create policy "materials: dono cria rascunho" on public.materials
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and school_id = public.current_school_id()
    and status = 'draft'
    and reviewed_at is null
  );
create policy "materials: dono apaga" on public.materials
  for delete to authenticated using (user_id = (select auth.uid()));
