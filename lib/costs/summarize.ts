import { z } from "zod";
import { dayKey, shiftDay } from "@/lib/progress/compute";

/**
 * Painel de gastos (CLAUDE.md §5 "Custos"): funções puras sobre as linhas de
 * ai_usage. Só números: nada de aluno, prompt ou conversa.
 */

export const usageRow = z.object({
  feature: z.string(),
  model: z.string(),
  input_tokens: z.number(),
  output_tokens: z.number(),
  cache_read_tokens: z.number(),
  cache_write_tokens: z.number(),
  cost_usd: z.coerce.number(),
  audio_seconds: z.number(),
  created_at: z.string(),
  /** Gasto da gravação do catálogo (linha sem aluno): fica fora das contas por aula. */
  catalog: z.boolean().default(false),
});
export type UsageRow = z.infer<typeof usageRow>;

export type Group = { key: string; calls: number; tokens: number; costUsd: number };

export type CallStats = {
  /** Aulas ao vivo no período. */
  calls: number;
  minutes: number;
  avgMinutes: number;
  /** Custo do Claude (tokens) por aula. */
  avgClaudeUsd: number;
  /** Voz e transcrição (LiveKit) por aula; null sem preço por minuto configurado. */
  avgVoiceUsd: number | null;
  /** Total por aula (Claude + voz); null sem preço por minuto. */
  avgTotalUsd: number | null;
  /** Custo de uma hora de aula; null sem preço por minuto. */
  hourUsd: number | null;
};

export type CostSummary = {
  days: number;
  totalUsd: number;
  /** Claude + voz estimada (quando há preço por minuto). */
  totalWithVoiceUsd: number | null;
  byFeature: Group[];
  byModel: Group[];
  /** Gasto por dia (mais antigo primeiro), incluindo dias zerados. */
  byDay: { day: string; costUsd: number }[];
  call: CallStats;
};

const tokensOf = (r: UsageRow) =>
  r.input_tokens + r.output_tokens + r.cache_read_tokens + r.cache_write_tokens;

function groupBy(rows: UsageRow[], key: (r: UsageRow) => string): Group[] {
  const map = new Map<string, Group>();
  for (const r of rows) {
    const k = key(r);
    const g = map.get(k) ?? { key: k, calls: 0, tokens: 0, costUsd: 0 };
    g.calls += 1;
    g.tokens += tokensOf(r);
    g.costUsd += r.cost_usd;
    map.set(k, g);
  }
  return [...map.values()].sort((a, b) => b.costUsd - a.costUsd || a.key.localeCompare(b.key));
}

/**
 * Resume o gasto dos últimos `days` dias (até `now`). `voiceUsdPerMinute` é o
 * preço de voz + transcrição + minuto de agente do LiveKit (conferido na fatura).
 */
export function summarizeCosts(
  rows: UsageRow[],
  opts: { now: Date; days: number; voiceUsdPerMinute: number | null },
): CostSummary {
  const today = dayKey(opts.now);
  const first = shiftDay(today, -(opts.days - 1));
  const inRange = rows.filter((r) => {
    const d = dayKey(new Date(r.created_at));
    return d >= first && d <= today;
  });

  const perDay = new Map<string, number>();
  for (const r of inRange) {
    const d = dayKey(new Date(r.created_at));
    perDay.set(d, (perDay.get(d) ?? 0) + r.cost_usd);
  }
  const byDay = Array.from({ length: opts.days }, (_, i) => {
    const day = shiftDay(first, i);
    return { day, costUsd: perDay.get(day) ?? 0 };
  });

  const calls = inRange.filter((r) => r.feature === "call");
  const minutes = calls.reduce((a, r) => a + r.audio_seconds, 0) / 60;
  const claudeCall = calls.reduce((a, r) => a + r.cost_usd, 0);
  const rate = opts.voiceUsdPerMinute;
  const n = calls.length;
  const avgClaudeUsd = n ? claudeCall / n : 0;
  const avgVoiceUsd = rate === null ? null : n ? (minutes * rate) / n : 0;
  const totalUsd = inRange.reduce((a, r) => a + r.cost_usd, 0);

  return {
    days: opts.days,
    totalUsd,
    totalWithVoiceUsd: rate === null ? null : totalUsd + minutes * rate,
    byFeature: groupBy(inRange, (r) => r.feature),
    byModel: groupBy(inRange, (r) => r.model),
    byDay,
    call: {
      calls: n,
      minutes,
      avgMinutes: n ? minutes / n : 0,
      avgClaudeUsd,
      avgVoiceUsd,
      avgTotalUsd: avgVoiceUsd === null ? null : avgClaudeUsd + avgVoiceUsd,
      hourUsd: rate === null ? null : minutes > 0 ? (claudeCall / minutes + rate) * 60 : rate * 60,
    },
  };
}

/**
 * Quando a aula ao vivo passou a usar as 62 aulas prontas do catálogo (deploy
 * de 04/12/2026, 15h40 em Brasília): o roteiro deixa de ser gerado na call.
 * O painel compara o gasto antes e depois deste momento.
 */
export const CATALOG_CALL_SINCE = "2026-12-04T18:40:00Z";

/** Separa as linhas antes e depois de um instante (ISO). */
export function splitAt(rows: UsageRow[], at: string): { before: UsageRow[]; after: UsageRow[] } {
  const t = Date.parse(at);
  const before: UsageRow[] = [];
  const after: UsageRow[] = [];
  for (const r of rows) (Date.parse(r.created_at) < t ? before : after).push(r);
  return { before, after };
}

/** "US$ 0,0123" (até 4 casas para valores pequenos). */
export function formatUsd(v: number): string {
  const digits = v !== 0 && Math.abs(v) < 1 ? 4 : 2;
  return `US$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/**
 * Forma canônica do e-mail: minúsculas e, no Gmail, sem pontos nem "+apelido"
 * (joao.silva@gmail.com e joaosilva@gmail.com são a mesma caixa).
 */
export function normalizeEmail(email: string): string {
  const e = email.trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return e;
  const domain = e.slice(at + 1);
  if (domain !== "gmail.com" && domain !== "googlemail.com") return e;
  const local = e.slice(0, at).split("+")[0]?.replaceAll(".", "") ?? "";
  return `${local}@gmail.com`;
}

/** E-mails da variável COST_ADMIN_EMAILS (aceita vírgula, ponto e vírgula, espaço e aspas). */
export function parseAllowList(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(/[,;\s]+/)
    .map((x) => x.replace(/["'<>]/g, "").trim())
    .filter((x) => x.includes("@"))
    .map(normalizeEmail);
}

/** Por que o painel abriu ou não (para o log do servidor; nunca inclui o e-mail). */
export type CostAccess = "ok" | "empty_list" | "no_email" | "not_listed";

export function costAccess(email: string | null | undefined, raw: string | undefined): CostAccess {
  const list = parseAllowList(raw);
  if (list.length === 0) return "empty_list";
  const e = email?.trim() ? normalizeEmail(email) : "";
  if (!e) return "no_email";
  return list.includes(e) ? "ok" : "not_listed";
}

export function isCostAdmin(email: string | null | undefined, raw: string | undefined): boolean {
  return costAccess(email, raw) === "ok";
}

/** Número positivo de uma variável de ambiente, ou null. */
export function positiveNumber(raw: string | undefined): number | null {
  const n = Number((raw ?? "").replace(",", "."));
  return raw && Number.isFinite(n) && n > 0 ? n : null;
}
