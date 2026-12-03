import { z } from "zod";
import { FIGURE_ELEMENTS, FIGURE_FIELDS_ALL, FIGURE_KINDS } from "@/components/whiteboard/figures";
import { parseLessonScript, type LessonScript } from "@/components/whiteboard/schema";
import { mathCheckSchema, type MathCheck } from "@/lib/math/verify";

/**
 * Formato da resposta do Claude para a aula: roteiro (PRD §6) + "status" + "check".
 * O JSON Schema abaixo vai na saída estruturada (garante a forma); a validação
 * de verdade (limites, coerência das marcas, gráfico) é a do Zod, depois.
 */

const str = { type: "string" } as const;
/** Todos os elementos de figura (a validação por tipo de figura é a do Zod). */
const ALL_ELEMENTS = [...new Set(Object.values(FIGURE_ELEMENTS).flat())];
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
                action("title", { text: str }, ["text"]),
                action("text", { text: str }, ["text"]),
                action("example", { text: str }, ["text"]),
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
                // Figura "achatada": tudo obrigatório (a saída estruturada aceita no
                // máximo 24 parâmetros opcionais no total). Vira o formato da lousa
                // em normalizeFigures, antes da validação.
                action(
                  "figure",
                  {
                    kind: { enum: [...FIGURE_KINDS] },
                    measures: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: { name: { enum: [...FIGURE_FIELDS_ALL] }, value: num },
                        required: ["name", "value"],
                        additionalProperties: false,
                      },
                    },
                    labels: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: { element: { enum: ALL_ELEMENTS }, text: str },
                        required: ["element", "text"],
                        additionalProperties: false,
                      },
                    },
                  },
                  ["kind", "measures", "labels"],
                ),
                action(
                  "reveal",
                  {
                    element: { enum: ALL_ELEMENTS },
                    text: str,
                    color: { enum: ["amber", "coral", "mint"] },
                  },
                  ["element", "text", "color"],
                ),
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
    steps: normalizeFigures(env.data.steps),
  });
  const check = mathCheckSchema.safeParse(env.data.check);
  const errors = [
    ...(script.ok ? [] : script.errors),
    ...(check.success ? [] : ["O bloco check está em formato inválido."]),
  ];
  if (!script.ok || !check.success || errors.length > 0) return { ok: false, errors };
  return { ok: true, status: "ok", script: script.script, check: check.data };
}

const flatFigure = z.object({
  type: z.literal("figure"),
  kind: z.string(),
  measures: z.array(z.object({ name: z.string(), value: z.number() })),
  labels: z.array(z.object({ element: z.string(), text: z.string() })),
});
const flatExample = z.object({ type: z.literal("example"), text: z.string() });
const flatReveal = z.object({
  type: z.literal("reveal"),
  element: z.string(),
  text: z.string(),
  color: z.string(),
});

/**
 * Converte figuras e destaques do formato "achatado" da saída estruturada para
 * o da lousa ({kind, side: 6, labels: {side: "6"}}). O resto passa intacto e é
 * validado depois pelo Zod da lousa.
 */
export function normalizeFigures(steps: unknown): unknown {
  if (!Array.isArray(steps)) return steps;
  return steps.map((step: unknown) => {
    if (typeof step !== "object" || step === null || !("do" in step) || !Array.isArray(step.do))
      return step;
    return {
      ...step,
      do: step.do.map((action: unknown) => {
        const fig = flatFigure.safeParse(action);
        if (fig.success) {
          const { measures, labels, ...rest } = fig.data;
          return {
            ...rest,
            ...Object.fromEntries(measures.map((m) => [m.name, m.value])),
            ...(labels.length > 0
              ? { labels: Object.fromEntries(labels.map((l) => [l.element, l.text])) }
              : {}),
          };
        }
        const ex = flatExample.safeParse(action);
        if (ex.success) return ex.data.text.trim() ? ex.data : { type: "example" };
        const rev = flatReveal.safeParse(action);
        if (rev.success) {
          const { text, ...rest } = rev.data;
          return text.trim() ? { ...rest, text } : rest;
        }
        return action;
      }),
    };
  });
}
