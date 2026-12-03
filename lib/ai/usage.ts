import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { estimateCostUsd, type TokenUsage } from "./pricing";

export type AiFeature =
  | "chat"
  | "lesson"
  | "flashcards"
  | "questions"
  | "material"
  | "moderation"
  | "call";

export type UsageRecord = {
  userId: string;
  schoolId: string;
  feature: AiFeature;
  model: string;
  usage: TokenUsage;
};

/**
 * Grava uma chamada em ai_usage (service role: o aluno não grava nem apaga).
 * Não guarda o prompt nem a resposta, só números.
 */
export async function recordUsage(r: UsageRecord): Promise<void> {
  const { error } = await createAdminClient()
    .from("ai_usage")
    .insert({
      user_id: r.userId,
      school_id: r.schoolId,
      feature: r.feature,
      model: r.model,
      input_tokens: r.usage.inputTokens,
      output_tokens: r.usage.outputTokens,
      cache_read_tokens: r.usage.cacheReadTokens,
      cache_write_tokens: r.usage.cacheWriteTokens,
      cost_usd: estimateCostUsd(r.model, r.usage),
    });
  // Falha ao registrar não derruba a resposta do aluno, mas fica no log do servidor.
  if (error) console.error("ai_usage: falha ao gravar", error.code);
}
