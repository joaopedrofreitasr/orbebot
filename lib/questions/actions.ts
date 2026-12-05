"use server";

import { z } from "zod";
import { messages } from "@/lib/i18n/pt-BR";
import { createClient } from "@/lib/supabase/server";
import { mistakeCard } from "./format";

const answerInput = z.strictObject({
  questionId: z.uuid(),
  answer: z.number().int().min(0).max(5),
  timeMs: z.number().int().min(0).max(86_400_000),
});
const questionRow = z.object({
  statement: z.string(),
  options: z.array(z.string()),
  correct_index: z.number().int(),
  explanation: z.string(),
});
const attemptRow = z.object({ answer: z.number().int(), is_correct: z.boolean() });
const idRow = z.object({ id: z.uuid() });

export type AnswerResult =
  | { ok: true; answer: number; isCorrect: boolean; correctIndex: number; explanation: string }
  | { ok: false };

/**
 * Grava a resposta (o banco decide se acertou) e só então devolve o gabarito
 * e a explicação. Se a questão já foi respondida, devolve a primeira resposta.
 */
export async function answerQuestion(
  questionId: string,
  answer: number,
  timeMs: number,
): Promise<AnswerResult> {
  const input = answerInput.safeParse({ questionId, answer, timeMs: Math.round(timeMs) });
  if (!input.success) return { ok: false };
  const supabase = await createClient();

  const question = questionRow.safeParse(
    (
      await supabase
        .from("questions")
        .select("statement, options, correct_index, explanation")
        .eq("id", input.data.questionId)
        .maybeSingle()
    ).data,
  );
  if (!question.success || input.data.answer >= question.data.options.length) return { ok: false };

  const previous = attemptRow.safeParse(
    (
      await supabase
        .from("attempts")
        .select("answer, is_correct")
        .eq("question_id", input.data.questionId)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle()
    ).data,
  );
  let attempt = previous.success ? previous.data : null;
  if (!attempt) {
    const inserted = attemptRow.safeParse(
      (
        await supabase
          .from("attempts")
          .insert({
            question_id: input.data.questionId,
            answer: input.data.answer,
            time_ms: input.data.timeMs,
          })
          .select("answer, is_correct")
          .single()
      ).data,
    );
    if (!inserted.success) return { ok: false };
    attempt = inserted.data;
  }

  return {
    ok: true,
    answer: attempt.answer,
    isCorrect: attempt.is_correct,
    correctIndex: question.data.correct_index,
    explanation: question.data.explanation,
  };
}

/**
 * Cria um flashcard com a questão errada no baralho "Meus erros"
 * (sem IA: enunciado na frente, resposta e explicação no verso).
 */
export async function saveMistakeCard(questionId: string): Promise<{ ok: boolean }> {
  const id = z.uuid().safeParse(questionId);
  if (!id.success) return { ok: false };
  const supabase = await createClient();

  const question = questionRow.safeParse(
    (
      await supabase
        .from("questions")
        .select("statement, options, correct_index, explanation")
        .eq("id", id.data)
        .maybeSingle()
    ).data,
  );
  if (!question.success) return { ok: false };
  const card = mistakeCard(question.data);

  const title = messages.questions.mistakeDeck;
  let deck = idRow.safeParse(
    (await supabase.from("decks").select("id").eq("title", title).limit(1).maybeSingle()).data,
  );
  if (!deck.success) {
    deck = idRow.safeParse(
      (
        await supabase
          .from("decks")
          .insert({ title, source_kind: "question" })
          .select("id")
          .single()
      ).data,
    );
  }
  if (!deck.success) return { ok: false };

  // Mesma questão não vira dois cartões.
  const exists = await supabase
    .from("cards")
    .select("id", { count: "exact", head: true })
    .eq("deck_id", deck.data.id)
    .eq("front", card.front);
  if ((exists.count ?? 0) > 0) return { ok: true };

  const created = idRow.safeParse(
    (
      await supabase
        .from("cards")
        .insert({ deck_id: deck.data.id, front: card.front, back: card.back, position: 0 })
        .select("id")
        .single()
    ).data,
  );
  if (!created.success) return { ok: false };
  const state = await supabase.from("card_states").insert({ card_id: created.data.id });
  return { ok: !state.error };
}
