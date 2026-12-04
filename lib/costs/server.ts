import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  isCostAdmin,
  positiveNumber,
  summarizeCosts,
  usageRow,
  type CostSummary,
} from "./summarize";

const PAGE = 1000;
const MAX_ROWS = 50_000;

/**
 * O usuário logado pode ver o painel de gastos? Só quem está em
 * COST_ADMIN_EMAILS (variável do servidor). Os alunos não veem nem sabem que existe.
 */
export async function canSeeCosts(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = z.string().safeParse(data?.claims?.email);
  return isCostAdmin(email.success ? email.data : null, process.env.COST_ADMIN_EMAILS);
}

/**
 * Gasto de IA e voz de todas as escolas (service role, só no servidor). Lê só
 * colunas numéricas de ai_usage: nenhum aluno é identificado.
 */
export async function loadCosts(days: number): Promise<CostSummary> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - (days + 1) * 86_400_000).toISOString();
  const rows: z.infer<typeof usageRow>[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await admin
      .from("ai_usage")
      .select(
        "feature, model, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_usd, audio_seconds, created_at",
      )
      .gte("created_at", since)
      .order("created_at", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error("Não consegui ler o uso de IA.");
    const parsed = z.array(usageRow).parse(data ?? []);
    rows.push(...parsed);
    if (parsed.length < PAGE) break;
  }
  return summarizeCosts(rows, {
    now: new Date(),
    days,
    voiceUsdPerMinute: positiveNumber(process.env.LIVEKIT_USD_PER_MINUTE),
  });
}
