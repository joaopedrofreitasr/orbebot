import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  callMinutesPerDay,
  evaluateCallLimit,
  evaluateLimit,
  limitConfig,
  startOfDayBrasilia,
  type DailyUsage,
  type LimitDecision,
} from "./limits";

const rows = z.array(
  z.object({
    feature: z.string(),
    input_tokens: z.number(),
    output_tokens: z.number(),
    audio_seconds: z.number(),
  }),
);
type Row = z.infer<typeof rows>[number];

async function todayRows(userId: string): Promise<Row[]> {
  const { data, error } = await createAdminClient()
    .from("ai_usage")
    .select("feature, input_tokens, output_tokens, audio_seconds")
    .eq("user_id", userId)
    .gte("created_at", startOfDayBrasilia())
    .limit(5000);
  if (error) throw new Error(`ai_usage: falha ao ler (${error.code})`);
  return rows.parse(data ?? []);
}

/** Uso de hoje do aluno no texto (chamadas e tokens). A call tem limite próprio. */
export function textUsage(all: Row[]): DailyUsage {
  const text = all.filter((r) => r.feature !== "call");
  return {
    messages: text.length,
    tokens: text.reduce((sum, r) => sum + r.input_tokens + r.output_tokens, 0),
  };
}

/** Segundos de aula por voz hoje. */
export function callSeconds(all: Row[]): number {
  return all.filter((r) => r.feature === "call").reduce((sum, r) => sum + r.audio_seconds, 0);
}

export async function getDailyUsage(userId: string): Promise<DailyUsage> {
  return textUsage(await todayRows(userId));
}

export async function checkDailyLimit(userId: string): Promise<LimitDecision> {
  return evaluateLimit(await getDailyUsage(userId), limitConfig());
}

/** Limite da aula por voz: minutos por dia. */
export async function checkCallLimit(userId: string): Promise<LimitDecision> {
  return evaluateCallLimit(callSeconds(await todayRows(userId)), callMinutesPerDay());
}
