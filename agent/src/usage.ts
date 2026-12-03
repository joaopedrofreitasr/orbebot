import { estimateCostUsd, type TokenUsage } from "./pricing.js";

/** Uso de um modelo, no formato que o AgentSession informa (só os campos usados aqui). */
export type SessionModelUsage = {
  type?: string;
  model?: string;
  inputTokens?: number;
  inputCachedTokens?: number;
  inputCacheCreationTokens?: number;
  outputTokens?: number;
};

export type UsageRow = {
  user_id: string;
  school_id: string;
  feature: "call";
  model: string;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  cost_usd: number;
  audio_seconds: number;
};

const nonNegative = (n: number | undefined) => Math.max(0, Math.round(n ?? 0));

/**
 * Monta a linha de ai_usage de uma call: tokens do Claude + duração da conversa.
 * Só números, nunca o que foi dito.
 */
export function buildUsageRow(input: {
  userId: string;
  schoolId: string;
  fallbackModel: string;
  modelUsage: SessionModelUsage[];
  durationSeconds: number;
}): UsageRow {
  const llm = input.modelUsage.filter((u) => u.type === "llm_usage");
  const sum = (pick: (u: SessionModelUsage) => number | undefined) =>
    llm.reduce((acc, u) => acc + nonNegative(pick(u)), 0);

  const cacheRead = sum((u) => u.inputCachedTokens);
  const cacheWrite = sum((u) => u.inputCacheCreationTokens);
  // O plugin soma os tokens do cache em inputTokens; aqui separamos.
  const input_ = Math.max(0, sum((u) => u.inputTokens) - cacheRead - cacheWrite);
  const usage: TokenUsage = {
    inputTokens: input_,
    outputTokens: sum((u) => u.outputTokens),
    cacheReadTokens: cacheRead,
    cacheWriteTokens: cacheWrite,
  };
  const model = llm.find((u) => u.model)?.model ?? input.fallbackModel;

  return {
    user_id: input.userId,
    school_id: input.schoolId,
    feature: "call",
    model,
    input_tokens: usage.inputTokens,
    output_tokens: usage.outputTokens,
    cache_read_tokens: usage.cacheReadTokens,
    cache_write_tokens: usage.cacheWriteTokens,
    cost_usd: estimateCostUsd(model, usage),
    audio_seconds: nonNegative(input.durationSeconds),
  };
}

/** Grava a linha em ai_usage pela API REST do Supabase (service role, só no agente). */
export async function insertUsage(
  supabaseUrl: string,
  serviceKey: string,
  row: UsageRow,
): Promise<void> {
  const headers: Record<string, string> = {
    apikey: serviceKey,
    "content-type": "application/json",
    prefer: "return=minimal",
  };
  // Chave antiga (JWT) também vai no Authorization; a nova (sb_secret_...) só no apikey.
  if (serviceKey.startsWith("eyJ")) headers.authorization = `Bearer ${serviceKey}`;

  const res = await fetch(new URL("/rest/v1/ai_usage", supabaseUrl), {
    method: "POST",
    headers,
    body: JSON.stringify(row),
  });
  if (!res.ok) throw new Error(`ai_usage: HTTP ${res.status}`);
}
