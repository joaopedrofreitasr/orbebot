import { z } from "zod";
import { FIGURE_ELEMENTS, FIGURE_FIELDS_ALL, FIGURE_KINDS } from "@/components/whiteboard/figures";
import { parseLessonScript, type LessonScript } from "@/components/whiteboard/schema";
import { mathCheckSchema, type MathCheck } from "@/lib/math/verify";

/**
 * Formato da resposta do Claude para a aula: roteiro (PRD §6) + "status" + "check".
 * Sem saída estruturada: a API recusa o JSON Schema completo da lousa ("compiled
 * grammar is too large"). O formato vai no prompt e a validação é a do Zod
 * (com uma nova tentativa explicando o erro).
 */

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
    data = JSON.parse(extractJson(text));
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
    ...(script.ok && !endsWithExercise(script.script)
      ? [
          'O último passo precisa escrever o exercício do aluno na lousa: "clear", "title" ("Sua vez") e "example" com o enunciado.',
        ]
      : []),
    ...(check.success
      ? []
      : [
          `O bloco check está em formato inválido (${check.error.issues
            .slice(0, 3)
            .map((i) => `${i.path.join(".") || "check"}: ${i.message}`)
            .join("; ")}).`,
        ]),
  ];
  if (!script.ok || !check.success || errors.length > 0) return { ok: false, errors };
  return { ok: true, status: "ok", script: script.script, check: check.data };
}

/** O exercício final ("sua vez") aparece escrito na lousa, não só falado. */
export function endsWithExercise(script: LessonScript): boolean {
  const last = script.steps.at(-1);
  return last?.do.some((a) => a.type === "example") ?? false;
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

/**
 * O JSON da resposta. O modelo às vezes cerca o JSON com ```json ou com uma
 * frase; pegamos do primeiro "{" ao último "}".
 */
export function extractJson(text: string): string {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  return start >= 0 && end > start ? text.slice(start, end + 1) : text;
}
