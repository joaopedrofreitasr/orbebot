import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { callClaude } from "@/lib/ai/client";
import { checkDailyLimit } from "@/lib/ai/daily-usage";
import { apiError, withApiErrors } from "@/lib/ai/http";
import { generateMaterial } from "@/lib/ai/materials";
import { modelFor } from "@/lib/ai/models";
import { materialsInputSchema } from "@/lib/ai/schemas";
import { recordUsage } from "@/lib/ai/usage";
import { normalizeDeckTitle } from "@/lib/flashcards/deck";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 120;

const profileRow = z.object({
  school_id: z.uuid(),
  grade: z.number().int().min(1).max(3).nullable(),
});
const sameRows = z.array(z.object({ id: z.uuid(), topic: z.string() }));
const idRow = z.object({ id: z.uuid() });

/**
 * POST /api/orbe/materials { topic, kind, style }
 * Gera um material (Sonnet, Zod, mathjs) e devolve { materialId }. Se o aluno
 * já tem um material do mesmo formato sobre o mesmo tema, devolve esse (cache).
 */
export const POST = withApiErrors(async (request: NextRequest) => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return apiError("unauthorized");

  const input = materialsInputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError("invalid_input");
  const topic = normalizeDeckTitle(input.data.topic);
  const { kind, style } = input.data;

  // Cache: mesmo formato e tema (RLS: só os materiais do aluno).
  const same = sameRows.safeParse(
    (await supabase.from("materials").select("id, topic").eq("kind", kind).limit(200)).data ?? [],
  );
  const hit = same.success
    ? same.data.find((m) => m.topic.toLowerCase() === topic.toLowerCase())
    : undefined;
  if (hit) return NextResponse.json({ materialId: hit.id, cached: true });

  const profile = profileRow.safeParse(
    (await supabase.from("profiles").select("school_id, grade").eq("id", userId).maybeSingle())
      .data,
  );
  if (!profile.success) return apiError("failed");

  const limit = await checkDailyLimit(userId);
  if (limit.status === "blocked") return apiError("limit_reached");

  const schoolId = profile.data.school_id;
  const grade = (profile.data.grade ?? 1) as 1 | 2 | 3;
  const result = await generateMaterial(
    { kind, topic, grade, style },
    // Passou do limite do dia: segue com o modelo menor (CLAUDE.md §5).
    modelFor(limit.status === "degraded" ? "fast" : "default"),
    {
      call: callClaude,
      record: (model, usage) =>
        recordUsage({ userId, schoolId, feature: "material", model, usage }),
    },
  );
  if (!result.ok) {
    return apiError(result.code === "invalid" ? "materials_failed" : result.code);
  }
  if (result.status === "off_topic") {
    return NextResponse.json(
      { error: { code: "off_topic", message: result.message } },
      { status: 422 },
    );
  }

  const saved = idRow.safeParse(
    (
      await supabase
        .from("materials")
        .insert({ kind, topic, grade, content: result.material.content })
        .select("id")
        .single()
    ).data,
  );
  if (!saved.success) return apiError("failed");
  return NextResponse.json({ materialId: saved.data.id, cached: false });
});
