import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { supportsServerFallback } from "./models";
import type { TokenUsage } from "./pricing";

/**
 * Único ponto do projeto que fala com a API da Anthropic (CLAUDE.md §5).
 * A chave fica só no servidor e nunca é registrada em log.
 */

export type AiErrorCode =
  "not_configured" | "rate_limited" | "overloaded" | "refused" | "truncated" | "failed";

export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AiError";
  }
}

let cached: Anthropic | null = null;

function getClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new AiError("not_configured", "ANTHROPIC_API_KEY não configurada.");
  cached ??= new Anthropic({ apiKey, maxRetries: 2, timeout: 300_000 });
  return cached;
}

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type CallInput = {
  model: string;
  /** Prompt fixo (persona + instruções). Vai com cache_control para o prompt caching. */
  system: string;
  messages: ChatMessage[];
  maxTokens: number;
  effort: "low" | "medium" | "high";
  /** Saída estruturada (JSON Schema). O resultado ainda é validado com Zod por quem chama. */
  jsonSchema?: Record<string, unknown>;
};

export type CallResult = {
  text: string;
  /** Modelo que respondeu (pode ser o de fallback). */
  model: string;
  usage: TokenUsage;
};

/** Faz a chamada. Lança AiError com código amigável; o uso vem no resultado. */
export async function callClaude(input: CallInput): Promise<CallResult> {
  const client = getClient();
  const fallback = supportsServerFallback(input.model);
  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await client.beta.messages.create({
      model: input.model,
      max_tokens: input.maxTokens,
      system: [{ type: "text", text: input.system, cache_control: { type: "ephemeral" } }],
      messages: input.messages,
      output_config: {
        effort: input.effort,
        ...(input.jsonSchema ? { format: { type: "json_schema", schema: input.jsonSchema } } : {}),
      },
      // Se o filtro de segurança recusar, a API tenta outro modelo na mesma chamada.
      ...(fallback
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
    });
  } catch (err) {
    throw toAiError(err);
  }

  const usage: TokenUsage = {
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
  };
  const text = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");

  if (response.stop_reason === "refusal") {
    throw Object.assign(new AiError("refused", "O modelo recusou o pedido."), {
      usage,
      model: response.model,
    });
  }
  if (response.stop_reason === "max_tokens") {
    throw Object.assign(new AiError("truncated", "A resposta passou do tamanho máximo."), {
      usage,
      model: response.model,
    });
  }
  return { text, model: response.model, usage };
}

/**
 * Mesma chamada, em streaming (chat): cada pedaço de texto vai para `onText`
 * assim que chega. Devolve o texto completo e o uso no fim.
 */
export async function streamClaude(
  input: Omit<CallInput, "jsonSchema">,
  onText: (delta: string) => void,
): Promise<CallResult> {
  const client = getClient();
  let response: Anthropic.Beta.BetaMessage;
  try {
    const stream = client.beta.messages.stream({
      model: input.model,
      max_tokens: input.maxTokens,
      system: [{ type: "text", text: input.system, cache_control: { type: "ephemeral" } }],
      messages: input.messages,
      output_config: { effort: input.effort },
    });
    stream.on("text", onText);
    response = await stream.finalMessage();
  } catch (err) {
    throw toAiError(err);
  }
  const usage: TokenUsage = {
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
  };
  const text = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  if (response.stop_reason === "refusal") {
    throw Object.assign(new AiError("refused", "O modelo recusou o pedido."), {
      usage,
      model: response.model,
    });
  }
  // Cortada no limite de tamanho: o texto parcial ainda serve no chat.
  return { text, model: response.model, usage };
}

/** Uso de uma chamada que falhou depois de gastar tokens (recusa, corte). */
export function usageOf(err: unknown): { usage: TokenUsage; model: string } | null {
  if (err instanceof AiError && "usage" in err && "model" in err) {
    const e = err as AiError & { usage: TokenUsage; model: string };
    return { usage: e.usage, model: e.model };
  }
  return null;
}

function toAiError(err: unknown): AiError {
  if (err instanceof AiError) return err;
  if (
    err instanceof Anthropic.AuthenticationError ||
    err instanceof Anthropic.PermissionDeniedError
  ) {
    return new AiError("not_configured", "Chave da Anthropic inválida.");
  }
  if (err instanceof Anthropic.RateLimitError)
    return new AiError("rate_limited", "Limite da API atingido.");
  if (err instanceof Anthropic.InternalServerError)
    return new AiError("overloaded", "API indisponível.");
  if (err instanceof Anthropic.APIConnectionError)
    return new AiError("overloaded", "Sem conexão com a API.");
  if (err instanceof Anthropic.APIError) {
    // A mensagem da API (sem a chave) ajuda a achar a causa nos testes de fumaça.
    return Object.assign(new AiError("failed", `Erro da API (${err.status ?? "?"}).`), {
      cause: err.message.slice(0, 300),
    });
  }
  return new AiError("failed", "Erro inesperado ao chamar a IA.");
}
