-- Catálogo de aulas prontas (gravadas): roteiro conferido + áudio com a voz do
-- Orbe, gerados uma vez pelo script scripts/catalog/build.ts (service_role).
-- Iguais para todos os alunos da escola: o aluno só lê o que está publicado.
-- Os flashcards e as questões prontos do tema (pacote pós-aula) ficam aqui
-- também e são copiados para as tabelas do aluno quando ele termina a aula.

create table public.catalog_lessons (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools (id) on delete cascade,
  slug        text not null check (slug ~ '^[a-z0-9-]{2,60}$'),
  track       text not null check (track ~ '^[a-z0-9-]{2,40}$'),
  grade       smallint not null check (grade between 1 and 3),
  title       text not null check (char_length(title) between 1 and 120),
  position    smallint not null default 0,
  -- Roteiro da lousa (mesmo formato de lessons.script), já conferido com mathjs.
  script      jsonb not null,
  -- Áudio por passo: {"voice": "...", "steps": [{"path": "...", "ms": 1234}]}.
  audio       jsonb,
  -- Pacote pós-aula pronto: [{front, back}] e [{statement, options, correct, explanation}].
  flashcards  jsonb,
  questions   jsonb,
  status      text not null default 'draft' check (status in ('draft', 'published')),
  model       text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (school_id, slug)
);

create index catalog_lessons_list_idx on public.catalog_lessons (school_id, track, position);

create trigger catalog_lessons_set_updated_at
  before update on public.catalog_lessons
  for each row execute function public.set_updated_at();

alter table public.catalog_lessons enable row level security;

-- Aluno lê só o catálogo publicado da própria escola. Sem políticas de escrita:
-- só a service_role (script do catálogo) grava.
create policy "catalog_lessons: escola lê publicadas"
  on public.catalog_lessons for select to authenticated
  using (school_id = public.current_school_id() and status = 'published');

-- Áudios das aulas prontas: bucket público (sem dados pessoais), escrita só
-- pela service_role. Em bancos sem o Storage (testes), não faz nada.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public)
    values ('catalog-audio', 'catalog-audio', true)
    on conflict (id) do nothing;
  end if;
end;
$$;
