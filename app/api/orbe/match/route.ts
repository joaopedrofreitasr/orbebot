import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { aiCatalogMatch } from "@/lib/ai/catalog-match";
import { AiError, callClaude, usageOf } from "@/lib/ai/client";
import { checkDailyLimit } from "@/lib/ai/daily-usage";
import { apiError, withApiErrors } from "@/lib/ai/http";
import { modelFor } from "@/lib/ai/models";
import { matchInputSchema } from "@/lib/ai/schemas";
import { recordUsage } from "@/lib/ai/usage";
import { localMatch, searchCatalog, toMatchResult, type MatchResult } from "@/lib/catalog/match";
import { getCatalogLesson, listCatalog } from "@/lib/catalog/server";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 30;

const profileRow = z.object({ school_id: z.uuid() });

/**
 * POST /api/orbe/match { request }
 * Aula com o Orbe: acha a aula pronta que atende o pedido do aluno.
 * Busca local primeiro (sem custo); se ela não decidir, o Haiku escolhe.
 * Resposta: { kind: "match", lesson } | { kind: "suggest", options } | { kind: "off_topic" }.
 */
export const POST = withApiErrors(async (request: NextRequest) => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return apiError("unauthorized");

  const input = matchInputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError("invalid_input");
  const query = input.data.request;

  const catalog = await listCatalog();
  if (!catalog.length) return NextResponse.json({ kind: "suggest", options: [] });

  let result: MatchResult;
  const local = localMatch(query, catalog);
  if (local) {
    result = { kind: "match", slug: local };
  } else {
    result = await askAi(supabase, userId, query, catalog);
  }

  if (result.kind === "match") {
    const lesson = await getCatalogLesson(result.slug);
    if (lesson) return NextResponse.json({ kind: "match", lesson });
    result = { kind: "suggest", slugs: [] };
  }
  if (result.kind === "off_topic") return NextResponse.json({ kind: "off_topic" });

  const slugs = result.slugs.length
    ? result.slugs
    : searchCatalog(query, catalog).map((s) => s.slug);
  const bySlug = new Map(catalog.map((c) => [c.slug, c.title]));
  const options = slugs
    .filter((s) => bySlug.has(s))
    .map((slug) => ({ slug, title: bySlug.get(slug) ?? "" }));
  return NextResponse.json({ kind: "suggest", options });
});

/** Haiku escolhe a aula. Sem limite ou com erro: as melhores da busca local. */
async function askAi(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  query: string,
  catalog: { slug: string; title: string }[],
): Promise<MatchResult> {
  const fallback: MatchResult = {
    kind: "suggest",
    slugs: searchCatalog(query, catalog).map((s) => s.slug),
  };
  const limit = await checkDailyLimit(userId);
  if (limit.status === "blocked") return fallback;
  const profile = profileRow.safeParse(
    (await supabase.from("profiles").select("school_id").eq("id", userId).maybeSingle()).data,
  );
  if (!profile.success) return fallback;
  const record = (model: string, usage: Parameters<typeof recordUsage>[0]["usage"]) =>
    recordUsage({ userId, schoolId: profile.data.school_id, feature: "moderation", model, usage });
  try {
    const ai = await aiCatalogMatch(query, modelFor("fast"), { call: callClaude, record });
    return ai ? toMatchResult(ai, catalog, query) : fallback;
  } catch (err) {
    const spent = usageOf(err);
    if (spent) await record(spent.model, spent.usage);
    if (err instanceof AiError) return fallback;
    throw err;
  }
}
