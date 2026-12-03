import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  evaluateLimit,
  limitConfig,
  startOfDayBrasilia,
  type DailyUsage,
  type LimitDecision,
} from "./limits";

const rows = z.array(z.object({ input_tokens: z.number(), output_tokens: z.number() }));

/** Uso de hoje do aluno (chamadas e tokens). */
export async function getDailyUsage(userId: string): Promise<DailyUsage> {
  const { data, error } = await createAdminClient()
    .from("ai_usage")
    .select("input_tokens, output_tokens")
    .eq("user_id", userId)
    .gte("created_at", startOfDayBrasilia())
    .limit(5000);
  if (error) throw new Error(`ai_usage: falha ao ler (${error.code})`);
  const parsed = rows.parse(data ?? []);
  return {
    messages: parsed.length,
    tokens: parsed.reduce((sum, r) => sum + r.input_tokens + r.output_tokens, 0),
  };
}

export async function checkDailyLimit(userId: string): Promise<LimitDecision> {
  return evaluateLimit(await getDailyUsage(userId), limitConfig());
}
