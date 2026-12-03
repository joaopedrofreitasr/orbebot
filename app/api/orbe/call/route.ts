import { NextResponse } from "next/server";
import { z } from "zod";
import { checkDailyLimit } from "@/lib/ai/daily-usage";
import { apiError, withApiErrors } from "@/lib/ai/http";
import { VOICE_IDS } from "@/lib/call/voice-lab";
import { createCallTicket, isVoiceLabEnabled } from "@/lib/livekit/token";
import { createClient } from "@/lib/supabase/server";

const profileRow = z.object({
  school_id: z.uuid(),
  grade: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable(),
});

/** Corpo opcional: a voz escolhida no laboratório de voz (só no link de teste). */
const bodySchema = z.object({ voice: z.enum(VOICE_IDS).optional() }).strict();

/**
 * POST /api/orbe/call
 * Entrega o "ingresso" da aula por voz: só para aluno logado e dentro do
 * limite diário. A sala já nasce com o agente Orbe chamado.
 */
export const POST = withApiErrors(async (req: Request) => {
  const raw: unknown = await req.json().catch(() => ({}));
  const body = bodySchema.safeParse(raw ?? {});
  if (!body.success) return apiError("invalid_input");

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return apiError("unauthorized");

  const profile = profileRow.safeParse(
    (await supabase.from("profiles").select("school_id, grade").eq("id", userId).maybeSingle())
      .data,
  );
  if (!profile.success) return apiError("failed");

  const limit = await checkDailyLimit(userId);
  if (limit.status === "blocked") return apiError("limit_reached");

  const ticket = await createCallTicket({
    userId,
    schoolId: profile.data.school_id,
    grade: profile.data.grade,
    voice: isVoiceLabEnabled() ? body.data.voice : undefined,
  });
  // O ingresso é pessoal e de curta duração: não pode ficar em cache.
  return NextResponse.json(ticket, { headers: { "cache-control": "no-store" } });
});
