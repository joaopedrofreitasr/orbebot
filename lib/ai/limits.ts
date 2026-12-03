import { z } from "zod";

/**
 * Limite diário por aluno (CLAUDE.md §5). O dia vira à meia-noite de Brasília.
 *   - até o limite: modelo normal;
 *   - passou do limite: avisa e usa o modelo menor (Haiku);
 *   - passou do teto (padrão 2× o limite): bloqueia até o dia seguinte.
 * Aulas que vêm do cache não contam (não chamam a API).
 */

export type LimitConfig = {
  messages: number;
  hardMessages: number;
  tokens: number;
  hardTokens: number;
};

const positiveInt = z.coerce.number().int().positive();

function envInt(value: string | undefined, fallback: number): number {
  const r = positiveInt.safeParse(value);
  return r.success ? r.data : fallback;
}

export function limitConfig(): LimitConfig {
  const messages = envInt(process.env.AI_DAILY_MESSAGE_LIMIT, 60);
  const tokens = envInt(process.env.AI_DAILY_TOKEN_LIMIT, 400_000);
  return {
    messages,
    hardMessages: Math.max(messages, envInt(process.env.AI_DAILY_HARD_LIMIT, messages * 2)),
    tokens,
    hardTokens: tokens * 2,
  };
}

export type DailyUsage = { messages: number; tokens: number };

export type LimitDecision =
  | { status: "ok" }
  | { status: "degraded" } // usar o modelo menor e avisar
  | { status: "blocked" };

export function evaluateLimit(used: DailyUsage, cfg: LimitConfig): LimitDecision {
  if (used.messages >= cfg.hardMessages || used.tokens >= cfg.hardTokens)
    return { status: "blocked" };
  if (used.messages >= cfg.messages || used.tokens >= cfg.tokens) return { status: "degraded" };
  return { status: "ok" };
}

/** Início do dia de hoje em Brasília (UTC−3, sem horário de verão desde 2019), em ISO. */
export function startOfDayBrasilia(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  const start = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate(),
    3,
    0,
    0,
  );
  return new Date(start).toISOString();
}
