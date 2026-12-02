-- =============================================================================
-- 0001 · Núcleo: escolas, perfis, consentimentos e funções auxiliares de RLS
-- =============================================================================
-- Convenções (CLAUDE.md §4):
--   * toda tabela de negócio tem school_id NOT NULL; as do aluno têm user_id;
--   * RLS ativo em todas as tabelas; políticas só para o papel `authenticated`
--     (o papel `anon` não tem política nenhuma, logo não lê nem escreve nada);
--   * o que só o servidor grava (cache de aulas, ai_usage) não tem política de
--     escrita: só a service_role (que ignora RLS) consegue gravar.

-- ---------------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- schools
-- ---------------------------------------------------------------------------
create table public.schools (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 120),
  slug        text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  -- No MVP existe uma única escola; novos alunos entram nela.
  is_default  boolean not null default false,
  created_at  timestamptz not null default now()
);

-- No máximo uma escola padrão.
create unique index schools_single_default on public.schools (is_default) where is_default;

alter table public.schools enable row level security;

-- ---------------------------------------------------------------------------
-- profiles (1:1 com auth.users). Sem e-mail aqui: ele fica só em auth.users.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  school_id     uuid not null references public.schools (id),
  -- Como o aluno quer ser chamado (pode ser só o primeiro nome).
  display_name  text check (char_length(display_name) between 1 and 60),
  -- Ano do ensino médio: 1, 2 ou 3.
  grade         smallint check (grade between 1 and 3),
  role          text not null default 'student' check (role in ('student', 'admin')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index profiles_school_id_idx on public.profiles (school_id);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

-- ---------------------------------------------------------------------------
-- Funções auxiliares usadas nas políticas.
-- SECURITY DEFINER para ler profiles sem cair em recursão de RLS.
-- ---------------------------------------------------------------------------
create or replace function public.current_school_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.school_id from public.profiles p where p.id = (select auth.uid());
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role = 'admin' from public.profiles p where p.id = (select auth.uid())),
    false
  );
$$;

revoke execute on function public.current_school_id() from public, anon;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.current_school_id() to authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Cria o perfil quando um usuário se cadastra (link mágico).
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
begin
  select id into v_school from public.schools where is_default limit 1;
  if v_school is null then
    raise exception 'Nenhuma escola padrão configurada (schools.is_default).';
  end if;

  insert into public.profiles (id, school_id) values (new.id, v_school);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- consents: aceite de termos e aviso de privacidade (histórico imutável).
-- ---------------------------------------------------------------------------
create table public.consents (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  school_id    uuid not null default public.current_school_id() references public.schools (id),
  kind         text not null check (kind in ('terms', 'privacy')),
  -- Versão do documento aceito (ex.: '2026-12-01').
  version      text not null check (char_length(version) between 1 and 40),
  accepted_at  timestamptz not null default now(),
  unique (user_id, kind, version)
);

alter table public.consents enable row level security;

-- ---------------------------------------------------------------------------
-- Políticas
-- ---------------------------------------------------------------------------

-- schools: o aluno vê só a própria escola. Escrita só pela service_role.
create policy "schools: membros leem a própria escola"
  on public.schools for select to authenticated
  using (id = public.current_school_id());

-- profiles: cada um lê e edita só o próprio perfil. Sem insert (o gatilho cria)
-- e sem delete (apagar a conta remove auth.users, que apaga em cascata).
create policy "profiles: dono lê"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles: dono atualiza"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- O aluno só pode mudar nome e ano; nunca role nem school_id.
revoke update on public.profiles from authenticated, anon;
grant update (display_name, grade) on public.profiles to authenticated;

-- consents: o aluno registra e lê os próprios aceites; não edita nem apaga.
create policy "consents: dono lê"
  on public.consents for select to authenticated
  using (user_id = (select auth.uid()));

create policy "consents: dono registra"
  on public.consents for insert to authenticated
  with check (user_id = (select auth.uid()) and school_id = public.current_school_id());
