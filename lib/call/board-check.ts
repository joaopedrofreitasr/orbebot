import "server-only";
import { parseLessonScript } from "@/components/whiteboard/schema";
import { describeIssues, verifyLesson } from "@/lib/math/verify";
import { type BoardCheckRequest, type BoardCheckResult, callCheckSchema } from "./board-contract";

const NO_FINAL = { kind: "none", latex: "", value: null } as const;

/**
 * Confere um trecho da lousa da call antes de ele aparecer para o aluno:
 *   - forma e coerência (mesmo validador do roteiro da aula por texto), olhando
 *     também os passos anteriores desde o último "clear" (marcas [[ ]], gráfico);
 *   - matemática de cada linha com mathjs (mesmo conferidor da aula por texto).
 * Nunca lança: devolve os erros em texto para o Orbe corrigir.
 */
export function checkCallBoard(req: BoardCheckRequest): BoardCheckResult {
  const check = callCheckSchema.safeParse(req.check ?? {});
  if (!check.success) {
    return {
      ok: false,
      errors: [
        "conferencia inválida: use variable (letra ou null), solutions (números) e values ({name, value}).",
      ],
    };
  }

  const steps = [...req.history, req.actions].map((d) => ({ say: "lousa", do: d }));
  const parsed = parseLessonScript({ title: "Aula ao vivo", plan: [], steps });
  if (!parsed.ok) {
    // Os passos anteriores já foram aceitos: os erros são do trecho novo.
    const last = `Passo ${steps.length}, `;
    return {
      ok: false,
      errors: parsed.errors.map((e) => (e.startsWith(last) ? e.slice(last.length) : e)),
    };
  }

  // Passos anteriores só servem para saber qual é a figura atual (rótulos de "reveal").
  let math: ReturnType<typeof verifyLesson>;
  try {
    math = verifyLesson(
      parsed.script,
      { ...check.data, final: NO_FINAL },
      { fromStep: parsed.script.steps.length - 1 },
    );
  } catch {
    // Falha inesperada da conferência não pode derrubar a lousa (o Orbe seguia só
    // por voz). Recusa com um motivo que o Orbe consegue corrigir.
    return {
      ok: false,
      errors: ["não consegui conferir uma das linhas; escreva as contas em LaTeX mais simples."],
    };
  }
  if (!math.ok) return { ok: false, errors: [describeIssues(math.issues)] };
  return { ok: true };
}
