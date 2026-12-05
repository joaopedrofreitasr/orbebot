import "server-only";
import { NextResponse } from "next/server";
import { messages } from "@/lib/i18n/pt-BR";
import type { AiErrorCode } from "./client";

const e = messages.ai.errors;

export type ApiErrorCode =
  | "unauthorized"
  | "invalid_input"
  | "limit_reached"
  | "call_limit_reached"
  | "lesson_failed"
  | "flashcards_failed"
  | "questions_failed"
  | "materials_failed"
  | AiErrorCode;

const STATUS: Record<ApiErrorCode, number> = {
  unauthorized: 401,
  invalid_input: 400,
  limit_reached: 429,
  call_limit_reached: 429,
  lesson_failed: 502,
  flashcards_failed: 502,
  questions_failed: 502,
  materials_failed: 502,
  not_configured: 503,
  rate_limited: 503,
  overloaded: 503,
  refused: 422,
  truncated: 502,
  failed: 502,
};

const MESSAGE: Record<ApiErrorCode, string> = {
  unauthorized: e.unauthorized,
  invalid_input: e.invalidInput,
  limit_reached: e.limitReached,
  call_limit_reached: e.callLimitReached,
  lesson_failed: e.lessonFailed,
  flashcards_failed: e.flashcardsFailed,
  questions_failed: e.questionsFailed,
  materials_failed: e.materialsFailed,
  not_configured: e.notConfigured,
  rate_limited: e.busy,
  overloaded: e.busy,
  refused: e.refused,
  truncated: e.lessonFailed,
  failed: e.failed,
};

/** Erro com mensagem amigável em pt-BR (nunca detalhes internos). */
export function apiError(code: ApiErrorCode): NextResponse {
  return NextResponse.json({ error: { code, message: MESSAGE[code] } }, { status: STATUS[code] });
}

/**
 * Envolve uma rota: falta de configuração vira "not_configured"; qualquer
 * outro erro inesperado vira mensagem amigável (e só o tipo vai para o log).
 */
export function withApiErrors<A extends unknown[]>(
  handler: (...args: A) => Promise<NextResponse>,
): (...args: A) => Promise<NextResponse> {
  return async (...args) => {
    try {
      return await handler(...args);
    } catch (err) {
      if (
        err instanceof Error &&
        (err.name === "ConfigError" || err.message.startsWith("Supabase não configurado"))
      ) {
        return apiError("not_configured");
      }
      console.error("api/orbe: erro inesperado", err instanceof Error ? err.name : typeof err);
      return apiError("failed");
    }
  };
}
