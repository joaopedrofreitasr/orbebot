"use server";

import { z } from "zod";
import { summarySchema } from "@/lib/materials/schema";
import { createClient } from "@/lib/supabase/server";
import { getCatalogLesson, type CatalogLesson } from "./server";

/**
 * Pacote pós-aula: copia os flashcards e as questões prontos da aula do
 * catálogo para as tabelas do aluno (sem IA, sem custo). Se ele já recebeu
 * o pacote desta aula, devolve o que já existe.
 */

const packSchema = z.object({
  title: z.string(),
  flashcards: z
    .array(z.object({ front: z.string().min(1).max(2000), back: z.string().min(1).max(4000) }))
    .nullable(),
  questions: z
    .array(
      z.object({
        statement: z.string().min(1).max(4000),
        options: z.array(z.string()).min(2).max(6),
        correct: z.number().int().min(0).max(5),
        explanation: z.string().min(1).max(8000),
      }),
    )
    .nullable(),
  // Coluna nova (migração 0200): pode não existir ainda.
  summary: summarySchema.nullable().optional().catch(null),
});
const idRow = z.object({ id: z.uuid() });

export type LessonPack =
  | {
      ok: true;
      deckId: string | null;
      cards: number;
      setId: string | null;
      questions: number;
      materialId: string | null;
    }
  | { ok: false };

export async function claimLessonPack(slug: string): Promise<LessonPack> {
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return { ok: false };
  const supabase = await createClient();
  const pack = packSchema.safeParse(
    (await supabase.from("catalog_lessons").select("*").eq("slug", slug).maybeSingle()).data,
  );
  if (!pack.success) return { ok: false };
  const { title, flashcards, questions, summary } = pack.data;

  // Flashcards: baralho com o título da aula (um por aula).
  let deckId: string | null = null;
  let cards = 0;
  if (flashcards?.length) {
    const existing = idRow.safeParse(
      (
        await supabase
          .from("decks")
          .select("id")
          .eq("title", title)
          .eq("source_kind", "lesson")
          .limit(1)
          .maybeSingle()
      ).data,
    );
    if (existing.success) {
      deckId = existing.data.id;
      cards = flashcards.length;
    } else {
      const deck = idRow.safeParse(
        (
          await supabase
            .from("decks")
            .insert({ title, source_kind: "lesson" })
            .select("id")
            .single()
        ).data,
      );
      if (deck.success) {
        const inserted = z.array(idRow).safeParse(
          (
            await supabase
              .from("cards")
              .insert(
                flashcards.map((c, i) => ({
                  deck_id: deck.data.id,
                  front: c.front,
                  back: c.back,
                  position: i,
                })),
              )
              .select("id")
          ).data,
        );
        if (inserted.success && inserted.data.length) {
          const states = await supabase
            .from("card_states")
            .insert(inserted.data.map((c) => ({ card_id: c.id })));
          if (!states.error) {
            deckId = deck.data.id;
            cards = inserted.data.length;
          }
        }
        if (!deckId) await supabase.from("decks").delete().eq("id", deck.data.id);
      }
    }
  }

  // Questões: conjunto com o tema da aula, nível médio (um por aula).
  let setId: string | null = null;
  let count = 0;
  if (questions?.length) {
    const existing = idRow.safeParse(
      (
        await supabase
          .from("question_sets")
          .select("id")
          .eq("topic", title)
          .eq("level", "medium")
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle()
      ).data,
    );
    if (existing.success) {
      setId = existing.data.id;
      count = questions.length;
    } else {
      const set = idRow.safeParse(
        (
          await supabase
            .from("question_sets")
            .insert({ topic: title, level: "medium" })
            .select("id")
            .single()
        ).data,
      );
      if (set.success) {
        const saved = await supabase.from("questions").insert(
          questions.map((q, i) => ({
            set_id: set.data.id,
            position: i,
            statement: q.statement,
            options: q.options,
            correct_index: q.correct,
            explanation: q.explanation,
            verified: true,
          })),
        );
        if (saved.error) await supabase.from("question_sets").delete().eq("id", set.data.id);
        else {
          setId = set.data.id;
          count = questions.length;
        }
      }
    }
  }

  // Resumo: vai para os materiais do aluno (rascunho, como todo material dele).
  let materialId: string | null = null;
  if (summary) {
    const existing = idRow.safeParse(
      (
        await supabase
          .from("materials")
          .select("id")
          .eq("kind", "summary")
          .eq("topic", title)
          .limit(1)
          .maybeSingle()
      ).data,
    );
    materialId = existing.success
      ? existing.data.id
      : (idRow.safeParse(
          (
            await supabase
              .from("materials")
              .insert({ kind: "summary", topic: title, content: summary })
              .select("id")
              .single()
          ).data,
        ).data?.id ?? null);
  }

  return { ok: true, deckId, cards, setId, questions: count, materialId };
}

/** Aula pronta pelo slug (Aula com o Orbe: o aluno escolheu uma sugestão). */
export async function loadCatalogLesson(slug: string): Promise<CatalogLesson | null> {
  const parsed = z
    .string()
    .regex(/^[a-z0-9-]{2,60}$/)
    .safeParse(slug);
  if (!parsed.success) return null;
  return getCatalogLesson(parsed.data);
}
