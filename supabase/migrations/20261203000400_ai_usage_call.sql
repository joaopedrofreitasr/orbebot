-- =============================================================================
-- 0004 · ai_usage: aula por voz (call com o agente Orbe no LiveKit)
-- =============================================================================
-- Nova função "call" e a duração da conversa em segundos (para o custo de voz
-- e o limite diário de minutos). Nada muda na RLS: só a service_role grava,
-- o aluno continua lendo apenas o próprio uso.

alter table public.ai_usage drop constraint ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check
  check (feature in ('chat', 'lesson', 'flashcards', 'questions', 'material', 'moderation', 'call'));

alter table public.ai_usage
  add column audio_seconds integer not null default 0 check (audio_seconds >= 0);
