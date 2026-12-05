import { z } from "zod";
import type { LessonPack } from "./actions";

/**
 * Pacote pós-aula de uma aula gerada na hora (fora do catálogo): pede
 * flashcards, questões e resumo às mesmas rotas das telas (com cache, limite
 * diário e uso gravado em ai_usage). Roda no navegador, em paralelo, enquanto
 * a aula acontece. Só falha se nada sair.
 */

const MAX_TOPIC = 120;

async function post<T>(url: string, body: unknown, schema: z.ZodType<T>): Promise<T | null> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const parsed = schema.safeParse(await res.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function generateLessonPack(title: string): Promise<LessonPack> {
  const topic = title.trim().slice(0, MAX_TOPIC);
  if (topic.length < 3) return { ok: false };
  const [deck, set, material] = await Promise.all([
    post("/api/orbe/flashcards", { topic }, z.object({ deckId: z.uuid() })),
    post("/api/orbe/questions", { topic, level: "medium" }, z.object({ setId: z.uuid() })),
    post(
      "/api/orbe/materials",
      { topic, kind: "summary", style: "step_by_step" },
      z.object({ materialId: z.uuid() }),
    ),
  ]);
  if (!deck && !set && !material) return { ok: false };
  return {
    ok: true,
    deckId: deck?.deckId ?? null,
    // As rotas não devolvem a quantidade: o painel mostra só o nome.
    cards: 0,
    setId: set?.setId ?? null,
    questions: 0,
    materialId: material?.materialId ?? null,
  };
}
