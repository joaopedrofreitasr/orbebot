// @vitest-environment node
import { describe, expect, it } from "vitest";
import { callClaude, AiError } from "@/lib/ai/client";
import { generateLesson } from "@/lib/ai/lesson";
import { modelFor } from "@/lib/ai/models";

/**
 * Teste de fumaça com a API de verdade (gasta alguns centavos). Só roda com
 * LESSON_SMOKE=1 (workflow manual "lesson-smoke"). Mostra só códigos e números:
 * nunca a chave nem o conteúdo da aula.
 */
const enabled = process.env.LESSON_SMOKE === "1";

describe.skipIf(!enabled)("roteiro da aula com a API de verdade", () => {
  it("gera e confere um roteiro", async () => {
    const model = modelFor("default");
    const started = Date.now();
    const result = await generateLesson({ topic: "Teorema de Pitágoras", grade: 1 }, model, {
      call: async (input) => {
        try {
          return await callClaude(input);
        } catch (err) {
          const raw = (err as { cause?: unknown }).cause;
          console.log(
            "smoke: erro da chamada",
            err instanceof AiError ? err.code : "?",
            String(err instanceof Error ? err.message : err).slice(0, 200),
            raw ? String(raw).slice(0, 300) : "",
          );
          throw err;
        }
      },
      record: async (m, usage) => {
        console.log("smoke: uso", m, usage.inputTokens, usage.outputTokens);
      },
    });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    if (result.ok && result.status === "ok") {
      console.log(
        "smoke: ok",
        result.model,
        `${result.script.steps.length} passos`,
        `${result.attempts} tentativa(s)`,
        `${seconds}s`,
      );
    } else {
      console.log("smoke: falhou", JSON.stringify(result).slice(0, 600), `${seconds}s`);
    }
    expect(result.ok).toBe(true);
  }, 240_000);
});
