import { z } from "zod";
import { parseLessonScript, type LessonScript } from "@/components/whiteboard/schema";
import { mathCheckSchema, type MathCheck } from "@/lib/math/verify";

/**
 * Formato da resposta do Claude para a aula: roteiro (PRD §6) + "status" + "check".
 * O JSON Schema abaixo vai na saída estruturada (garante a forma); a validação
 * de verdade (limites, coerência das marcas, gráfico) é a do Zod, depois.
 */

const str = { type: "string" } as const;
const num = { type: "number" } as const;

function action(type: string, props: Record<string, unknown> = {}, required: string[] = []) {
  return {
    type: "object",
    properties: { type: { const: type }, ...props },
    required: ["type", ...required],
    additionalProperties: false,
  };
}

export const LESSON_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    status: { enum: ["ok", "off_topic"] },
    title: str,
    plan: { type: "array", items: str },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          say: str,
          plan_index: { type: "integer" },
          do: {
            type: "array",
            items: {
              anyOf: [
                action("write", { latex: str, emphasis: { type: "boolean" } }, ["latex"]),
                action("highlight", { target: str, color: { enum: ["amber", "coral", "mint"] } }, [
                  "target",
                ]),
                action("strike", { target: str }, ["target"]),
                action("annotate", { text: str }, ["text"]),
                action("plot", { fn: str, xmin: num, xmax: num, ymin: num, ymax: num }, ["fn"]),
                action("point", { x: num, y: num, text: str }, ["x", "y"]),
                action(
                  "triangle",
                  {
                    a: num,
                    b: num,
                    labels: {
                      type: "object",
                      properties: { a: str, b: str, c: str },
                      additionalProperties: false,
                    },
                  },
                  ["a", "b"],
                ),
                action("label", { target: { enum: ["a", "b", "c"] }, text: str }, [
                  "target",
                  "text",
                ]),
                action("clear"),
                action("pause", { ms: { type: "integer" } }),
              ],
            },
          },
        },
        required: ["say", "plan_index", "do"],
        additionalProperties: false,
      },
    },
    check: {
      type: "object",
      properties: {
        variable: { anyOf: [str, { type: "null" }] },
        solutions: { type: "array", items: num },
        values: {
          type: "array",
          items: {
            type: "object",
            properties: { name: str, value: num },
            required: ["name", "value"],
            additionalProperties: false,
          },
        },
        final: {
          type: "object",
          properties: {
            kind: { enum: ["solve", "identity", "value", "none"] },
            latex: str,
            value: { anyOf: [num, { type: "null" }] },
          },
          required: ["kind", "latex", "value"],
          additionalProperties: false,
        },
      },
      required: ["variable", "solutions", "values", "final"],
      additionalProperties: false,
    },
  },
  required: ["status", "title", "plan", "steps", "check"],
  additionalProperties: false,
};

const envelope = z.object({
  status: z.enum(["ok", "off_topic"]),
  title: z.unknown(),
  plan: z.unknown(),
  steps: z.unknown(),
  check: z.unknown(),
});

const offTopic = z.tuple([z.object({ say: z.string().min(1).max(400) })], z.unknown());

export type ParsedLesson =
  | { ok: true; status: "ok"; script: LessonScript; check: MathCheck }
  | { ok: true; status: "off_topic"; message: string }
  | { ok: false; errors: string[] };

/** Lê a resposta do Claude. Nunca lança; erros em pt-BR (vão para a nova tentativa). */
export function parseLessonResponse(text: string): ParsedLesson {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["A resposta não é um JSON válido."] };
  }
  const env = envelope.safeParse(data);
  if (!env.success)
    return {
      ok: false,
      errors: ["Faltam campos obrigatórios (status, title, plan, steps, check)."],
    };

  if (env.data.status === "off_topic") {
    // Fora do tema: só a frase do Orbe interessa (a lousa não é usada).
    const say = offTopic.safeParse(env.data.steps);
    return {
      ok: true,
      status: "off_topic",
      message: say.success
        ? say.data[0].say
        : "Eu só dou aulas de matemática. Que tema você quer estudar?",
    };
  }

  const script = parseLessonScript({
    title: env.data.title,
    plan: env.data.plan,
    steps: env.data.steps,
  });
  const check = mathCheckSchema.safeParse(env.data.check);
  const errors = [
    ...(script.ok ? [] : script.errors),
    ...(check.success ? [] : ["O bloco check está em formato inválido."]),
  ];
  if (!script.ok || !check.success || errors.length > 0) return { ok: false, errors };
  return { ok: true, status: "ok", script: script.script, check: check.data };
}
