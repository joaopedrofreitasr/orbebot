import { getCatalogLesson, listCatalog, matchCatalogTitle } from "@/lib/catalog/server";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { parseLessonScript } from "@/components/whiteboard/schema";
import { callClaude } from "@/lib/ai/client";
import { checkDailyLimit } from "@/lib/ai/daily-usage";
import { apiError, withApiErrors } from "@/lib/ai/http";
import { generateLesson, lessonRequestHash, type Grade } from "@/lib/ai/lesson";
import { downgrade, modelFor } from "@/lib/ai/models";
import { lessonInputSchema } from "@/lib/ai/schemas";
import { recordUsage } from "@/lib/ai/usage";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// A geração (com uma nova tentativa) pode levar mais de um minuto.
export const maxDuration = 180;

const profileRow = z.object({
  school_id: z.uuid(),
  grade: z.number().int().min(1).max(3).nullable(),
});
const cachedRow = z.object({ id: z.uuid(), script: z.unknown() });

/**
 * POST /api/orbe/lesson { topic, grade? }
 * Devolve uma aula do cache do aluno ou gera, valida, confere e guarda uma nova.
 */
export const POST = withApiErrors(async (request: NextRequest) => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return apiError("unauthorized");

  const input = lessonInputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError("invalid_input");

  const profile = profileRow.safeParse(
    (await supabase.from("profiles").select("school_id, grade").eq("id", userId).maybeSingle())
      .data,
  );
  if (!profile.success) return apiError("failed");

  const grade: Grade = input.data.grade ?? (profile.data.grade as Grade | null) ?? 1;
  const req = { topic: input.data.topic, grade };
  const hash = lessonRequestHash(req);

  // 1) Catálogo: tema com aula pronta usa o roteiro já conferido (sem IA).
  const catalog = await listCatalog();
  const slug = matchCatalogTitle(input.data.topic, catalog);
  const ready = slug ? await getCatalogLesson(slug) : null;
  if (ready) {
    return NextResponse.json({
      lesson: { id: null, script: ready.script },
      cached: true,
      catalogSlug: ready.slug,
    });
  }

  // 1b) Cache: a mesma aula não é gerada de novo (e não gasta IA).
  const cached = cachedRow.safeParse(
    (
      await supabase
        .from("lessons")
        .select("id, script")
        .eq("user_id", userId)
        .eq("request_hash", hash)
        .maybeSingle()
    ).data,
  );
  if (cached.success) {
    const script = parseLessonScript(cached.data.script);
    if (script.ok) {
      return NextResponse.json({
        lesson: { id: cached.data.id, script: script.script },
        cached: true,
      });
    }
  }

  // 2) Limite diário.
  const limit = await checkDailyLimit(userId);
  if (limit.status === "blocked") return apiError("limit_reached");
  const degraded = limit.status === "degraded";
  const model = modelFor(degraded ? downgrade() : "default");

  // 3) Gera, valida e confere (com uma nova tentativa).
  const schoolId = profile.data.school_id;
  const result = await generateLesson(req, model, {
    call: callClaude,
    record: (m, usage) => recordUsage({ userId, schoolId, feature: "lesson", model: m, usage }),
  });

  if (!result.ok) {
    return apiError(
      result.code === "invalid" || result.code === "math" ? "lesson_failed" : result.code,
    );
  }
  if (result.status === "off_topic") {
    return NextResponse.json({ offTopic: true, message: result.message, degraded });
  }

  // 4) Guarda no cache do aluno (service role: o aluno não grava aulas direto).
  const admin = createAdminClient();
  const { data: saved, error } = await admin
    .from("lessons")
    .upsert(
      {
        user_id: userId,
        school_id: schoolId,
        request_hash: hash,
        request: req.topic,
        title: result.script.title,
        script: result.script,
        verified: true,
        model: result.model,
      },
      { onConflict: "user_id,request_hash" },
    )
    .select("id")
    .single();
  if (error) console.error("lessons: falha ao gravar", error.code);
  const id = z.object({ id: z.uuid() }).safeParse(saved);

  return NextResponse.json({
    lesson: { id: id.success ? id.data.id : null, script: result.script },
    cached: false,
    degraded,
  });
});
