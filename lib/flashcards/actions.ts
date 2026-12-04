"use server";

import { z } from "zod";
import { RATINGS, schedule } from "@/lib/srs/sm2";
import { createClient } from "@/lib/supabase/server";

const reviewInput = z.strictObject({
  cardId: z.uuid(),
  rating: z.enum(RATINGS),
});
const stateRow = z.object({
  ease: z.coerce.number(),
  interval_days: z.number().int(),
  reps: z.number().int(),
  lapses: z.number().int(),
});

/**
 * Grava a resposta do aluno a um cartão: calcula a próxima revisão (SM-2),
 * atualiza card_states e registra em reviews. RLS garante que o cartão é dele.
 */
export async function reviewCard(cardId: string, rating: string): Promise<{ ok: boolean }> {
  const input = reviewInput.safeParse({ cardId, rating });
  if (!input.success) return { ok: false };
  const supabase = await createClient();

  const current = stateRow.safeParse(
    (
      await supabase
        .from("card_states")
        .select("ease, interval_days, reps, lapses")
        .eq("card_id", input.data.cardId)
        .maybeSingle()
    ).data,
  );
  if (!current.success) return { ok: false };

  const next = schedule(
    {
      ease: current.data.ease,
      intervalDays: current.data.interval_days,
      reps: current.data.reps,
      lapses: current.data.lapses,
    },
    input.data.rating,
    new Date(),
  );

  const updated = await supabase
    .from("card_states")
    .update({
      ease: next.ease,
      interval_days: next.intervalDays,
      reps: next.reps,
      lapses: next.lapses,
      due_at: next.dueAt.toISOString(),
    })
    .eq("card_id", input.data.cardId);
  if (updated.error) return { ok: false };

  await supabase.from("reviews").insert({
    card_id: input.data.cardId,
    rating: input.data.rating,
    interval_days: next.intervalDays,
  });
  return { ok: true };
}
