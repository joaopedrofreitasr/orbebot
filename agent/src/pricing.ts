/**
 * Cópia dos preços de lib/ai/pricing.ts (US$ por milhão de tokens).
 * O teste lib/ai/persona-sync.test.ts confere que as duas tabelas batem.
 */
type Price = { input: number; output: number; cacheRead: number };

export const PRICES: Record<string, Price> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-sonnet-5": { input: 2, output: 10, cacheRead: 0.2 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-opus-5": { input: 5, output: 25, cacheRead: 0.5 },
  "claude-opus-4-8": { input: 5, output: 25, cacheRead: 0.5 },
};

export type TokenUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
};

/** Custo estimado em dólares. Modelo desconhecido: usa o preço do Opus (pior caso). */
export function estimateCostUsd(model: string, u: TokenUsage): number {
  const p = PRICES[model] ?? (PRICES["claude-opus-5"] as Price);
  const cost =
    (u.inputTokens * p.input +
      u.outputTokens * p.output +
      u.cacheReadTokens * p.cacheRead +
      u.cacheWriteTokens * p.input * 1.25) /
    1_000_000;
  return Math.round(cost * 1e6) / 1e6;
}
