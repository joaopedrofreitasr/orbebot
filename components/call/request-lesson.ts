import { z } from "zod";
import { lessonScriptSchema, type LessonScript } from "@/components/whiteboard/schema";
import { messages } from "@/lib/i18n/pt-BR";

// A resposta da API também é validada aqui: nunca renderizamos JSON não validado.
const lessonResponse = z.union([
  z.object({
    lesson: z.object({ id: z.string().nullable(), script: lessonScriptSchema }),
    cached: z.boolean(),
    degraded: z.boolean().optional(),
    catalogSlug: z
      .string()
      .regex(/^[a-z0-9-]{2,60}$/)
      .optional(),
  }),
  z.object({ offTopic: z.literal(true), message: z.string() }),
  z.object({ error: z.object({ code: z.string(), message: z.string() }) }),
]);

export type LessonFetch =
  | {
      kind: "lesson";
      script: LessonScript;
      cached: boolean;
      degraded: boolean;
      /** Aula pronta do catálogo (tem pacote pós-aula). */
      catalogSlug: string | null;
    }
  | { kind: "off_topic"; message: string }
  | { kind: "error"; message: string; code: string };

/**
 * Roteiro da aula (POST /api/orbe/lesson): do cache do aluno ou gerado pelo
 * Sonnet, validado e conferido com mathjs. Usado pela aula por texto e pela call.
 */
export async function fetchLessonScript(topic: string): Promise<LessonFetch> {
  let body: unknown;
  try {
    const res = await fetch("/api/orbe/lesson", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ topic }),
    });
    body = await res.json();
  } catch {
    return { kind: "error", message: messages.lesson.networkError, code: "network" };
  }
  const parsed = lessonResponse.safeParse(body);
  if (!parsed.success)
    return { kind: "error", message: messages.ai.errors.failed, code: "bad_reply" };
  const data = parsed.data;
  if ("error" in data) return { kind: "error", message: data.error.message, code: data.error.code };
  if ("offTopic" in data) return { kind: "off_topic", message: data.message };
  return {
    kind: "lesson",
    script: data.lesson.script,
    cached: data.cached,
    degraded: data.degraded ?? false,
    catalogSlug: data.catalogSlug ?? null,
  };
}
