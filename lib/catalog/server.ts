import "server-only";
import { z } from "zod";
import { parseLessonScript, type LessonScript } from "@/components/whiteboard/schema";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { catalogAudioUrl } from "@/lib/voice/recorded-voice";

/** Leitura do catálogo pelo aluno (RLS: só o publicado da escola dele). */

export type CatalogItem = { slug: string; track: string; grade: number; title: string };

export type CatalogLesson = {
  slug: string;
  title: string;
  script: LessonScript;
  clips: { text: string; url: string }[];
};

const listRows = z.array(
  z.object({ slug: z.string(), track: z.string(), grade: z.number().int(), title: z.string() }),
);
const audioSchema = z.object({
  steps: z.array(z.object({ path: z.string().min(1), ms: z.number() })),
});

export async function listCatalog(): Promise<CatalogItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("catalog_lessons")
    .select("slug, track, grade, title")
    .order("position", { ascending: true })
    .limit(300);
  const rows = listRows.safeParse(data ?? []);
  return rows.success ? rows.data : [];
}

export async function getCatalogLesson(slug: string): Promise<CatalogLesson | null> {
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("catalog_lessons")
    .select("slug, title, script, audio")
    .eq("slug", slug)
    .maybeSingle();
  const row = z
    .object({ slug: z.string(), title: z.string(), script: z.unknown(), audio: z.unknown() })
    .safeParse(data);
  if (!row.success) return null;
  const parsed = parseLessonScript(row.data.script);
  if (!parsed.ok) return null;
  const audio = audioSchema.safeParse(row.data.audio);
  const { url } = getSupabasePublicEnv();
  const clips = audio.success
    ? parsed.script.steps.flatMap((step, i) => {
        const a = audio.data.steps[i];
        return a ? [{ text: step.say, url: catalogAudioUrl(url, a.path) }] : [];
      })
    : [];
  return { slug: row.data.slug, title: row.data.title, script: parsed.script, clips };
}

/** Aula do catálogo cujo título bate com o pedido (para a call e a aula por texto). */
export function matchCatalogTitle(
  topic: string,
  items: { slug: string; title: string }[],
): string | null {
  const norm = (s: string) =>
    s
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9º° ]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const wanted = norm(topic);
  return items.find((i) => norm(i.title) === wanted)?.slug ?? null;
}
