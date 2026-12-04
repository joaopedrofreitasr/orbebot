// @vitest-environment node
import { describe, expect, it } from "vitest";
import { AiError, callClaude } from "@/lib/ai/client";
import { generateLesson } from "@/lib/ai/lesson";
import { parseLessonResponse } from "@/lib/ai/lesson-format";
import { modelFor } from "@/lib/ai/models";
import { describeIssues, verifyLesson } from "@/lib/math/verify";

/**
 * Teste de fumaça com a API de verdade (gasta alguns centavos). Só roda com
 * LESSON_SMOKE=1 (workflow "lesson-smoke"). Mostra só códigos, números e os
 * erros de validação: nunca a chave.
 */
const enabled = process.env.LESSON_SMOKE === "1";
const TOPICS = ["Equação do 1º grau", "Equação do 2º grau", "Teorema de Pitágoras"];

describe.skipIf(!enabled)("roteiro da aula com a API de verdade", () => {
  it.each(TOPICS)(
    "gera e confere: %s",
    async (topic) => {
      const model = modelFor("default");
      const started = Date.now();
      const result = await generateLesson({ topic, grade: 1 }, model, {
        call: async (input) => {
          try {
            const r = await callClaude(input);
            // Diagnóstico de cada tentativa (o que a validação e o mathjs acharam).
            const parsed = parseLessonResponse(r.text);
            if (!parsed.ok) console.log(`smoke[${topic}]: inválido:`, parsed.errors.join(" | "));
            else if (parsed.status === "ok") {
              const v = verifyLesson(parsed.script, parsed.check, { exerciseLast: true });
              if (!v.ok) console.log(`smoke[${topic}]: conta:`, describeIssues(v.issues));
            }
            return r;
          } catch (err) {
            const cause = (err as { cause?: unknown }).cause;
            console.log(
              `smoke[${topic}]: erro da chamada`,
              err instanceof AiError ? err.code : "?",
              cause ? String(cause).slice(0, 300) : "",
            );
            throw err;
          }
        },
        record: async (m, usage) => {
          console.log(`smoke[${topic}]: uso`, m, usage.inputTokens, usage.outputTokens);
        },
      });
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(
        `smoke[${topic}]:`,
        result.ok && result.status === "ok"
          ? `ok, ${result.script.steps.length} passos, ${result.attempts} tentativa(s)`
          : `falhou ${JSON.stringify(result).slice(0, 600)}`,
        `${seconds}s`,
      );
      expect(result.ok).toBe(true);
    },
    240_000,
  );
});
