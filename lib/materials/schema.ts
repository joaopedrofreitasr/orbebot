import { z } from "zod";

/**
 * Conteúdo dos materiais (coluna materials.content), por formato.
 * Validado com Zod na geração e de novo na leitura (nunca renderizar JSON não validado).
 */

export const MATERIAL_KINDS = ["summary", "topic_map", "exercise_list"] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

export const LEARNING_STYLES = ["everyday", "step_by_step"] as const;
export type LearningStyle = (typeof LEARNING_STYLES)[number];

const line = (max: number) => z.string().trim().min(1).max(max);

export const summarySchema = z.strictObject({
  title: line(80),
  intro: line(400),
  sections: z
    .array(z.strictObject({ heading: line(60), points: z.array(line(300)).min(1).max(6) }))
    .min(2)
    .max(5),
  formulas: z.array(z.strictObject({ latex: line(160), meaning: line(200) })).max(6),
  tips: z.array(line(200)).max(4),
});

export const topicMapSchema = z.strictObject({
  title: line(80),
  center: line(60),
  branches: z
    .array(z.strictObject({ label: line(50), children: z.array(line(120)).min(1).max(5) }))
    .min(3)
    .max(6),
});

const exerciseCheck = z.strictObject({
  variable: z
    .string()
    .regex(/^[a-zA-Z]$/)
    .nullable(),
  solutions: z.array(z.number()).max(6),
  equation: z.string().max(300),
  answer: z.string().max(300),
  answer_values: z.array(z.number()).max(6),
});

export const exerciseSchema = z.strictObject({
  statement: line(600),
  hint: line(240),
  answer: line(200),
  solution: line(1500),
});

/** Como fica guardado (sem o bloco de conferência, que é só do servidor). */
export const exerciseListSchema = z.strictObject({
  title: line(80),
  exercises: z.array(exerciseSchema).min(4).max(12),
});

/** Como o Claude devolve a lista (com a conferência de cada exercício). */
export const generatedExerciseListSchema = z.strictObject({
  title: line(80),
  exercises: z
    .array(exerciseSchema.extend({ check: exerciseCheck }))
    .min(4)
    .max(12),
});
export type GeneratedExercise = z.infer<typeof generatedExerciseListSchema>["exercises"][number];

export type SummaryContent = z.infer<typeof summarySchema>;
export type TopicMapContent = z.infer<typeof topicMapSchema>;
export type ExerciseListContent = z.infer<typeof exerciseListSchema>;

export type MaterialContent =
  | { kind: "summary"; content: SummaryContent }
  | { kind: "topic_map"; content: TopicMapContent }
  | { kind: "exercise_list"; content: ExerciseListContent };

/** Lê o conteúdo guardado de um material. null se não passar na validação. */
export function parseMaterial(kind: string, content: unknown): MaterialContent | null {
  if (kind === "summary") {
    const r = summarySchema.safeParse(content);
    return r.success ? { kind, content: r.data } : null;
  }
  if (kind === "topic_map") {
    const r = topicMapSchema.safeParse(content);
    return r.success ? { kind, content: r.data } : null;
  }
  if (kind === "exercise_list") {
    const r = exerciseListSchema.safeParse(content);
    return r.success ? { kind, content: r.data } : null;
  }
  return null;
}

/** Minutos de leitura estimados (200 palavras por minuto, mínimo 1). */
export function readingMinutes(m: MaterialContent): number {
  const text = JSON.stringify(m.content).replace(/[{}[\]",:]/g, " ");
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
