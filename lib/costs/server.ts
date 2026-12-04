import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  costAccess,
  positiveNumber,
  CATALOG_CALL_SINCE,
  splitAt,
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
  let email = z.string().safeParse(data?.claims?.email).data ?? null;
  if (!email && data?.claims?.sub) {
    // Sessão sem e-mail no token: lê da conta.
    const { data: user } = await supabase.auth.getUser();
    email = user.user?.email ?? null;
  }
  const access = costAccess(email, process.env.COST_ADMIN_EMAILS);
  // Só o motivo, nunca o e-mail.
  if (access !== "ok") console.warn(`painel de gastos bloqueado: ${access}`);
  return access === "ok";
}

/**
 * Gasto de IA e voz de todas as escolas (service role, só no servidor). Lê só
 * colunas numéricas de ai_usage (o user_id vira só "é do catálogo?"): nenhum
 * aluno é identificado.
 */
/** Linha do banco: o user_id só diz se é do catálogo (nulo) e é descartado aqui. */
const dbRow = usageRow
  .omit({ catalog: true })
  .extend({ user_id: z.string().nullable() })
  .transform(({ user_id, ...r }) => ({ ...r, catalog: user_id === null }));

export type CostReport = {
  all: CostSummary;
  /** Gravação do catálogo (aulas prontas): gasto único, sem aluno. */
  catalog: CostSummary;
  /** Antes das aulas prontas na call. */
  before: CostSummary;
  /** Depois das aulas prontas na call. */
  after: CostSummary;
};

export async function loadCosts(days: number): Promise<CostReport> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - (days + 1) * 86_400_000).toISOString();
  const rows: z.infer<typeof usageRow>[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await admin
      .from("ai_usage")
      .select(
        "user_id, feature, model, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_usd, audio_seconds, created_at",
      )
      .gte("created_at", since)
      .order("created_at", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error("Não consegui ler o uso de IA.");
    const parsed = z.array(dbRow).parse(data ?? []);
    rows.push(...parsed);
    if (parsed.length < PAGE) break;
  }
  const opts = {
    now: new Date(),
    days,
    voiceUsdPerMinute: positiveNumber(process.env.LIVEKIT_USD_PER_MINUTE),
  };
  const students = rows.filter((r) => !r.catalog);
  const { before, after } = splitAt(students, CATALOG_CALL_SINCE);
  return {
    all: summarizeCosts(rows, opts),
    catalog: summarizeCosts(
      rows.filter((r) => r.catalog),
      opts,
    ),
    before: summarizeCosts(before, opts),
    after: summarizeCosts(after, opts),
  };
}
