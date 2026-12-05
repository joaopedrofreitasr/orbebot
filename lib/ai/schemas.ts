import { z } from "zod";

/** Entradas das rotas /api/orbe/* (validadas no servidor). */

const text = (min: number, max: number) =>
  z
    .string()
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(min).max(max));

export const lessonInputSchema = z.strictObject({
  topic: text(3, 200),
  grade: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
});

export const chatInputSchema = z.strictObject({
  /** Conversa existente; sem ela, uma nova é criada. */
  conversationId: z.uuid().optional(),
  // Mantém as quebras de linha (contas em linhas separadas); só limpa o excesso.
  message: z
    .string()
    .transform((s) =>
      s
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim(),
    )
    .pipe(z.string().min(1).max(2000)),
});

export const flashcardsInputSchema = z.strictObject({
  topic: text(3, 120),
});

export const questionsInputSchema = z.strictObject({
  topic: text(3, 120),
  level: z.enum(["easy", "medium", "hard"]),
});

export const materialsInputSchema = z.strictObject({
  topic: text(3, 120),
  kind: z.enum(["summary", "topic_map", "exercise_list"]),
  style: z.enum(["everyday", "step_by_step"]),
});

export const askInputSchema = z.strictObject({
  /** Título da aula em andamento. */
  topic: text(1, 200),
  /** O que o Orbe acabou de dizer (passo atual). */
  context: text(0, 400).optional(),
  question: text(1, 300),
});

/** Aula com o Orbe: o pedido do aluno para achar a aula pronta. */
export const matchInputSchema = z.strictObject({ request: text(2, 200) });

export type LessonInput = z.infer<typeof lessonInputSchema>;
export type ChatInput = z.infer<typeof chatInputSchema>;
export type AskInput = z.infer<typeof askInputSchema>;
