import { NextResponse } from "next/server";
import { apiError, withApiErrors } from "@/lib/ai/http";
import { checkCallBoard } from "@/lib/call/board-check";
import { boardCheckRequestSchema } from "@/lib/call/board-contract";
import { createClient } from "@/lib/supabase/server";

/** Tamanho máximo do corpo (30 passos de até 10 ações curtas cabem com folga). */
const MAX_BODY_BYTES = 64_000;

/**
 * POST /api/orbe/call/board
 * Confere (Zod + mathjs) o que o Orbe quer escrever na lousa da call antes de
 * aparecer para o aluno. Não chama a IA nem grava nada: só valida.
 */
export const POST = withApiErrors(async (request: Request) => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return apiError("unauthorized");

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return apiError("invalid_input");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return apiError("invalid_input");
  }
  const input = boardCheckRequestSchema.safeParse(body);
  if (!input.success) return apiError("invalid_input");

  return NextResponse.json(checkCallBoard(input.data), {
    headers: { "cache-control": "no-store" },
  });
});
