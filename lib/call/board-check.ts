import "server-only";
import { parseLessonScript, type LessonScript } from "@/components/whiteboard/schema";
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

  const newStep = parsed.script.steps.at(-1);
  if (!newStep) return { ok: false, errors: ["nenhuma ação para mostrar."] };
  const only: LessonScript = { title: parsed.script.title, plan: [], steps: [newStep] };
  const math = verifyLesson(only, { ...check.data, final: NO_FINAL });
  if (!math.ok) return { ok: false, errors: [describeIssues(math.issues)] };
  return { ok: true };
}
