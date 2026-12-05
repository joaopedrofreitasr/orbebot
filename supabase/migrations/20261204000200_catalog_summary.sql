-- Resumo pronto de cada aula do catálogo (formato "summary" de lib/materials/schema.ts).
-- Entra no pacote pós-aula: é copiado para os materiais do aluno quando ele termina a aula.
alter table public.catalog_lessons add column summary jsonb;
