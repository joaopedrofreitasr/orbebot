-- Dados iniciais (rodam em `supabase db reset`). Sem dados pessoais.
insert into public.schools (name, slug, is_default)
values ('Orbe', 'orbe', true)
on conflict (slug) do nothing;

-- Trilha de Álgebra do MVP (tópicos fixos).
insert into public.topics (school_id, track, slug, title, position)
select s.id, 'algebra', t.slug, t.title, t.position
from public.schools s
cross join (values
  ('conjuntos',          'Conjuntos numéricos',     1),
  ('expressoes',         'Expressões algébricas',   2),
  ('equacao-1-grau',     'Equação do 1º grau',      3),
  ('sistemas',           'Sistemas lineares',       4),
  ('equacao-2-grau',     'Equação do 2º grau',      5),
  ('funcao-afim',        'Função afim',             6),
  ('funcao-quadratica',  'Função quadrática',       7),
  ('exponencial',        'Função exponencial',      8),
  ('logaritmo',          'Logaritmo',               9)
) as t(slug, title, position)
where s.slug = 'orbe'
on conflict (school_id, track, slug) do nothing;
