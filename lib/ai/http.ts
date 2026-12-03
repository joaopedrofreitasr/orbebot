import "server-only";
import { NextResponse } from "next/server";
import { messages } from "@/lib/i18n/pt-BR";
import type { AiErrorCode } from "./client";

const e = messages.ai.errors;

export type ApiErrorCode =
  "unauthorized" | "invalid_input" | "limit_reached" | "lesson_failed" | AiErrorCode;

const STATUS: Record<ApiErrorCode, number> = {
  unauthorized: 401,
  invalid_input: 400,
  limit_reached: 429,
  lesson_failed: 502,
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
  lesson_failed: e.lessonFailed,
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
