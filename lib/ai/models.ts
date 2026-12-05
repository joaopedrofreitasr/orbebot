import { z } from "zod";

/**
 * IDs de modelo por nível (CLAUDE.md §5). Vêm das variáveis de ambiente;
 * os padrões abaixo valem se elas não estiverem definidas.
 *   fast    -> chat, perguntas durante a aula, flashcards, questões
 *   default -> roteiro da lousa, explicações difíceis, materiais
 *   heavy   -> tarefas raras e pesadas
 */
export type ModelTier = "fast" | "default" | "heavy";

const DEFAULTS: Record<ModelTier, string> = {
  fast: "claude-haiku-5-5",
  default: "claude-sonnet-5-5",
  heavy: "claude-opus-5-5",
};

const modelId = z.string().regex(/^claude-[a-z0-9-]+$/);

function fromEnv(tier: ModelTier): string | undefined {
  // Leitura explícita (sem process.env[variável]) para ficar fácil de auditar.
  switch (tier) {
    case "fast":
      return process.env.AI_MODEL_FAST;
    case "default":
      return process.env.AI_MODEL_DEFAULT;
    case "heavy":
      return process.env.AI_MODEL_HEAVY;
  }
}

export function modelFor(tier: ModelTier): string {
  const parsed = modelId.safeParse(fromEnv(tier));
  return parsed.success ? parsed.data : DEFAULTS[tier];
}

/** O nível abaixo (usado quando o aluno passa do limite diário). */
export function downgrade(): ModelTier {
  return "fast";
}

/**
 * Modelos que aceitam o fallback do servidor ("fallbacks": "default"): se o
 * filtro de segurança recusar, a API tenta outro modelo na mesma chamada.
 * O Haiku não tem fallback.
 */
export function supportsServerFallback(model: string): boolean {
  return /^claude-(sonnet-5-5|opus-5-5|opus-5|fable-5)/.test(model);
}
