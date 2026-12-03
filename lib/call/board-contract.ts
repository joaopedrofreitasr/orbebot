import { z } from "zod";

/**
 * Lousa da aula por voz: contrato entre o agente Orbe, o navegador e o servidor.
 *
 * 1. O agente chama a ferramenta "lousa" e manda ações semânticas por RPC
 *    (método CALL_BOARD_RPC) para o navegador do aluno.
 * 2. O navegador pede ao servidor (POST /api/orbe/call/board) que valide as
 *    ações (Zod) e confira a matemática (mathjs).
 * 3. Se estiver tudo certo, a lousa anima; a resposta do RPC diz ao agente se
 *    deu certo ou quais erros corrigir.
 *
 * O agente guarda uma cópia de CALL_BOARD_RPC (agent/src/board.ts), conferida
 * pelo teste lib/ai/persona-sync.test.ts.
 */
export const CALL_BOARD_RPC = "orbe.lousa";

/** Passos aceitos desde o último "clear" que o navegador reenvia (coerência das marcas). */
export const MAX_BOARD_HISTORY = 30;

/** Conferência opcional que o Orbe manda junto (mesmos campos da aula por texto, sem "final"). */
export const callCheckSchema = z.strictObject({
  variable: z
    .string()
    .regex(/^[a-zA-Z](?:_[a-zA-Z0-9]+)?$/)
    .nullable()
    .default(null),
  solutions: z.array(z.number()).max(10).default([]),
  values: z
    .array(
      z.strictObject({
        name: z.string().regex(/^\\?[a-zA-Z]+(?:_[a-zA-Z0-9]+)?$/),
        value: z.number(),
      }),
    )
    .max(20)
    .default([]),
});

/** O que o agente manda pelo RPC (a forma fina é validada no servidor). */
export const boardRpcPayloadSchema = z.object({
  actions: z.array(z.unknown()).min(1).max(10),
  check: z.unknown().optional(),
});

/** Corpo de POST /api/orbe/call/board. */
export const boardCheckRequestSchema = z.object({
  history: z.array(z.array(z.unknown()).max(10)).max(MAX_BOARD_HISTORY),
  actions: z.array(z.unknown()).min(1).max(10),
  check: z.unknown().optional(),
});

export type BoardCheckRequest = z.infer<typeof boardCheckRequestSchema>;

/** Resposta do servidor (e, em JSON, a resposta do RPC ao agente). */
export type BoardCheckResult = { ok: true } | { ok: false; errors: string[] };
