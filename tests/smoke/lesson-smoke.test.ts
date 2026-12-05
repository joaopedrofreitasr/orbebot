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

describe.skipIf(!enabled)("chat com a API de verdade (streaming)", () => {
  it("responde aos poucos, com matemática em LaTeX", async () => {
    const { streamClaude } = await import("@/lib/ai/client");
    const { CHAT_SYSTEM } = await import("@/lib/ai/personas");
    const { buildChatMessages } = await import("@/lib/chat/conversation");
    let chunks = 0;
    const started = Date.now();
    let firstMs = 0;
    const r = await streamClaude(
      {
        model: modelFor("fast"),
        system: CHAT_SYSTEM,
        messages: buildChatMessages([], "Como resolvo 2x + 3 = 11?", 1),
        maxTokens: 4_000,
        effort: "low",
      },
      () => {
        if (chunks++ === 0) firstMs = Date.now() - started;
      },
    );
    console.log(
      `smoke[chat]: ${r.model}, ${chunks} pedaços, 1º em ${firstMs} ms, total ${Date.now() - started} ms, ${r.usage.inputTokens} in / ${r.usage.outputTokens} out, latex=${r.text.includes("$")}`,
    );
    expect(chunks).toBeGreaterThan(1);
    expect(r.text.length).toBeGreaterThan(20);
  }, 120_000);
});

describe.skipIf(!enabled)("flashcards com a API de verdade", () => {
  it.each(["equação do 2º grau", "porcentagem"])(
    "gera um baralho conferido: %s",
    async (topic) => {
      const { generateFlashcards } = await import("@/lib/ai/flashcards");
      const started = Date.now();
      let calls = 0;
      let outTokens = 0;
      const r = await generateFlashcards({ topic, grade: 1 }, modelFor("fast"), {
        call: async (input) => {
          calls++;
          try {
            const res = await callClaude(input);
            outTokens += res.usage.outputTokens;
            return res;
          } catch (err) {
            if (err instanceof AiError) console.log(`smoke[cards ${topic}]: erro ${err.code}`);
            throw err;
          }
        },
        record: async () => {},
      });
      console.log(
        `smoke[cards ${topic}]: ok=${r.ok}, ${r.ok && r.status === "ok" ? r.cards.length : 0} cartões, ${calls} chamadas, ${outTokens} out, ${Date.now() - started} ms`,
      );
      expect(r).toMatchObject({ ok: true, status: "ok" });
    },
    180_000,
  );
});

describe.skipIf(!enabled)("questões com a API de verdade", () => {
  it.each([
    ["equação do 2º grau", "medium"],
    ["porcentagem", "easy"],
  ] as const)(
    "gera questões com gabarito conferido: %s (%s)",
    async (topic, level) => {
      const { generateQuestions, checkQuestion } = await import("@/lib/ai/questions");
      const started = Date.now();
      let calls = 0;
      let outTokens = 0;
      const r = await generateQuestions({ topic, level, grade: 1 }, modelFor("fast"), {
        call: async (input) => {
          calls++;
          try {
            const res = await callClaude(input);
            outTokens += res.usage.outputTokens;
            // Só códigos e números: quais questões falharam na conferência.
            try {
              const parsed = JSON.parse(res.text) as { questions?: unknown[] };
              const bad = (parsed.questions ?? []).flatMap((q, i) => {
                try {
                  return checkQuestion(q as Parameters<typeof checkQuestion>[0]) ? [i + 1] : [];
                } catch {
                  return [i + 1];
                }
              });
              console.log(
                `smoke[questões ${topic}]: chamada ${calls}, falharam: [${bad.join(",")}]`,
              );
            } catch {
              console.log(`smoke[questões ${topic}]: chamada ${calls}, JSON inválido`);
            }
            return res;
          } catch (err) {
            if (err instanceof AiError) console.log(`smoke[questões ${topic}]: erro ${err.code}`);
            throw err;
          }
        },
        record: async () => {},
      });
      console.log(
        `smoke[questões ${topic}]: ok=${r.ok}, ${r.ok && r.status === "ok" ? r.questions.length : 0} questões, ${calls} chamadas, ${outTokens} out, ${Date.now() - started} ms`,
      );
      expect(r).toMatchObject({ ok: true, status: "ok" });
    },
    240_000,
  );
});

describe.skipIf(!enabled)("materiais com a API de verdade", () => {
  it.each(["summary", "topic_map", "exercise_list"] as const)(
    "gera um material conferido: %s",
    async (kind) => {
      const { generateMaterial } = await import("@/lib/ai/materials");
      const started = Date.now();
      let calls = 0;
      let outTokens = 0;
      const r = await generateMaterial(
        { kind, topic: "equação do 2º grau", grade: 1, style: "everyday" },
        modelFor("default"),
        {
          call: async (input) => {
            calls++;
            try {
              const res = await callClaude(input);
              outTokens += res.usage.outputTokens;
              return res;
            } catch (err) {
              if (err instanceof AiError) console.log(`smoke[material ${kind}]: erro ${err.code}`);
              throw err;
            }
          },
          record: async () => {},
        },
      );
      console.log(
        `smoke[material ${kind}]: ok=${r.ok}, ${calls} chamadas, ${outTokens} out, ${Date.now() - started} ms`,
      );
      expect(r).toMatchObject({ ok: true, status: "ok" });
    },
    240_000,
  );
});
