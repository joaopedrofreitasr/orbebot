import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { callClaude } from "@/lib/ai/client";
import { checkDailyLimit } from "@/lib/ai/daily-usage";
import { generateFlashcards } from "@/lib/ai/flashcards";
import { apiError, withApiErrors } from "@/lib/ai/http";
import { modelFor } from "@/lib/ai/models";
import { flashcardsInputSchema } from "@/lib/ai/schemas";
import { recordUsage } from "@/lib/ai/usage";
import { normalizeDeckTitle } from "@/lib/flashcards/deck";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const profileRow = z.object({
  school_id: z.uuid(),
  grade: z.number().int().min(1).max(3).nullable(),
});
const deckRows = z.array(z.object({ id: z.uuid(), title: z.string() }));
const idRow = z.object({ id: z.uuid() });
const cardIdRows = z.array(z.object({ id: z.uuid() }));

/**
 * POST /api/orbe/flashcards { topic }
 * Cria um baralho com o Orbe e devolve { deckId }. Se o aluno já tem um
 * baralho com o mesmo tema, devolve esse (cache: não gasta IA de novo).
 * Off-topic: { message } com status 422.
 */
export const POST = withApiErrors(async (request: NextRequest) => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return apiError("unauthorized");

  const input = flashcardsInputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError("invalid_input");
  const title = normalizeDeckTitle(input.data.topic);

  // Cache: baralho do aluno com o mesmo tema (RLS: só os dele).
  const existing = deckRows.safeParse(
    (await supabase.from("decks").select("id, title").limit(200)).data ?? [],
  );
  const same = existing.success
    ? existing.data.find((d) => normalizeDeckTitle(d.title).toLowerCase() === title.toLowerCase())
    : undefined;
  if (same) return NextResponse.json({ deckId: same.id, cached: true });

  const profile = profileRow.safeParse(
    (await supabase.from("profiles").select("school_id, grade").eq("id", userId).maybeSingle())
      .data,
  );
  if (!profile.success) return apiError("failed");

  const limit = await checkDailyLimit(userId);
  if (limit.status === "blocked") return apiError("limit_reached");

  const schoolId = profile.data.school_id;
  const result = await generateFlashcards(
    { topic: title, grade: (profile.data.grade ?? 1) as 1 | 2 | 3 },
    modelFor("fast"),
    {
      call: callClaude,
      record: (model, usage) =>
        recordUsage({ userId, schoolId, feature: "flashcards", model, usage }),
    },
  );
  if (!result.ok) return apiError(result.code === "invalid" ? "flashcards_failed" : result.code);
  if (result.status === "off_topic") {
    return NextResponse.json(
      { error: { code: "off_topic", message: result.message } },
      { status: 422 },
    );
  }

  const deck = idRow.safeParse(
    (await supabase.from("decks").insert({ title, source_kind: "topic" }).select("id").single())
      .data,
  );
  if (!deck.success) return apiError("failed");

  const cards = cardIdRows.safeParse(
    (
      await supabase
        .from("cards")
        .insert(
          result.cards.map((c, i) => ({
            deck_id: deck.data.id,
            front: c.front,
            back: c.back,
            position: i,
          })),
        )
        .select("id")
    ).data,
  );
  if (!cards.success || cards.data.length === 0) {
    await supabase.from("decks").delete().eq("id", deck.data.id);
    return apiError("failed");
  }
  const states = await supabase
    .from("card_states")
    .insert(cards.data.map((c) => ({ card_id: c.id })));
  if (states.error) {
    await supabase.from("decks").delete().eq("id", deck.data.id);
    return apiError("failed");
  }

  return NextResponse.json({ deckId: deck.data.id, cached: false });
});
