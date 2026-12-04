import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { callClaude } from "@/lib/ai/client";
import { checkDailyLimit } from "@/lib/ai/daily-usage";
import { apiError, withApiErrors } from "@/lib/ai/http";
import { modelFor } from "@/lib/ai/models";
import { generateQuestions } from "@/lib/ai/questions";
import { questionsInputSchema } from "@/lib/ai/schemas";
import { recordUsage } from "@/lib/ai/usage";
import { normalizeDeckTitle } from "@/lib/flashcards/deck";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 120;

const profileRow = z.object({
  school_id: z.uuid(),
  grade: z.number().int().min(1).max(3).nullable(),
});
const setRows = z.array(z.object({ id: z.uuid(), topic: z.string() }));
const idRows = z.array(z.object({ id: z.uuid() }));
const idRow = z.object({ id: z.uuid() });

/**
 * POST /api/orbe/questions { topic, level }
 * Cria um conjunto de questões (gabarito conferido com mathjs) e devolve
 * { setId }. Se o aluno já tem um conjunto igual ainda não terminado,
 * devolve esse (cache). Off-topic: { error } com status 422.
 */
export const POST = withApiErrors(async (request: NextRequest) => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return apiError("unauthorized");

  const input = questionsInputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError("invalid_input");
  const topic = normalizeDeckTitle(input.data.topic);
  const { level } = input.data;

  // Cache: conjunto igual com questões sem resposta (RLS: só os do aluno).
  const sets = setRows.safeParse(
    (
      await supabase
        .from("question_sets")
        .select("id, topic")
        .eq("level", level)
        .order("created_at", { ascending: false })
        .limit(100)
    ).data ?? [],
  );
  const same = sets.success
    ? sets.data.find((s) => normalizeDeckTitle(s.topic).toLowerCase() === topic.toLowerCase())
    : undefined;
  if (same) {
    const questions = idRows.safeParse(
      (await supabase.from("questions").select("id").eq("set_id", same.id)).data ?? [],
    );
    const ids = questions.success ? questions.data.map((q) => q.id) : [];
    const answered = ids.length
      ? ((
          await supabase
            .from("attempts")
            .select("question_id", { count: "exact", head: true })
            .in("question_id", ids)
        ).count ?? 0)
      : 0;
    if (ids.length > 0 && answered < ids.length) {
      return NextResponse.json({ setId: same.id, cached: true });
    }
  }

  const profile = profileRow.safeParse(
    (await supabase.from("profiles").select("school_id, grade").eq("id", userId).maybeSingle())
      .data,
  );
  if (!profile.success) return apiError("failed");

  const limit = await checkDailyLimit(userId);
  if (limit.status === "blocked") return apiError("limit_reached");

  const schoolId = profile.data.school_id;
  const result = await generateQuestions(
    { topic, level, grade: (profile.data.grade ?? 1) as 1 | 2 | 3 },
    modelFor("fast"),
    {
      call: callClaude,
      record: (model, usage) =>
        recordUsage({ userId, schoolId, feature: "questions", model, usage }),
    },
  );
  if (!result.ok) {
    return apiError(result.code === "invalid" ? "questions_failed" : result.code);
  }
  if (result.status === "off_topic") {
    return NextResponse.json(
      { error: { code: "off_topic", message: result.message } },
      { status: 422 },
    );
  }

  const set = idRow.safeParse(
    (await supabase.from("question_sets").insert({ topic, level }).select("id").single()).data,
  );
  if (!set.success) return apiError("failed");

  const saved = await supabase.from("questions").insert(
    result.questions.map((q, i) => ({
      set_id: set.data.id,
      position: i,
      statement: q.statement,
      options: q.options,
      correct_index: q.correct,
      explanation: q.explanation,
      verified: true,
    })),
  );
  if (saved.error) {
    await supabase.from("question_sets").delete().eq("id", set.data.id);
    return apiError("failed");
  }

  return NextResponse.json({ setId: set.data.id, cached: false });
});
