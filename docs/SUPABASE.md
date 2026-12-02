# Supabase: como configurar

Passo a passo para ligar o banco, o login e os testes de permissão (RLS).

## 1. Criar o projeto
1. Crie um projeto em https://supabase.com (região São Paulo, se disponível).
2. Em **Project Settings → API**, copie a URL e a chave `anon` para o `.env.local`:
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   SUPABASE_SERVICE_ROLE_KEY=...   # só no servidor, nunca no cliente
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```

## 2. Aplicar as migrações
Na sua máquina, na raiz do projeto:
```bash
npx supabase login
npx supabase link --project-ref <id-do-projeto>
npx supabase db push --dry-run      # mostra o que vai rodar
npx supabase db push --include-seed # aplica migrações + escola padrão + trilha
```
Nunca altere tabelas pelo painel: toda mudança vira um arquivo em `supabase/migrations`.

## 3. Login com link mágico
Em **Authentication → URL Configuration**:
- **Site URL**: `http://localhost:3000` (depois, o domínio da Vercel).
- **Redirect URLs**: `http://localhost:3000/auth/confirm` (e o equivalente em produção).

Em **Authentication → Email Templates → Magic Link**, troque o link do botão por:
```
{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=magiclink
```
Assim o link funciona mesmo se o aluno abrir o e-mail em outro aparelho.
(O template padrão também funciona, mas só no mesmo navegador em que pediu o link.)

O e-mail gratuito do Supabase tem limite baixo de envios por hora. Para muitos
alunos, configure um SMTP próprio em **Authentication → SMTP Settings**.

## 4. Testes de RLS
Provam que um aluno não lê nem escreve dados de outro.

Com Supabase local (precisa de Docker):
```bash
npx supabase start
npx supabase db reset
RLS_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run test:rls
```
Com qualquer Postgres 15+ vazio (sem Docker), os testes criam sozinhos um esquema
`auth` igual ao do Supabase e aplicam as migrações:
```bash
RLS_TEST_DATABASE_URL=postgresql://usuario@localhost/banco_vazio npm run test:rls
```
Nunca aponte `RLS_TEST_DATABASE_URL` para o banco de produção.

## 5. Tarefas de administração (sem tela no app)
Pelo **SQL Editor** ou **Table Editor** do Supabase:
- **Publicar material** (etiqueta "Revisado"):
  `update materials set status = 'published', reviewed_at = now() where id = '...';`
- **Gasto de IA por função e modelo:**
  `select feature, model, sum(cost_usd) from ai_usage group by 1, 2 order by 3 desc;`
- **Editar a trilha:** tabela `topics` (ou `supabase/seed.sql`).
