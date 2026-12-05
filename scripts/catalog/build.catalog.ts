/**
 * Monta o catálogo de aulas prontas (CLAUDE.md §6, decisão 2026-12-04).
 * Roda no GitHub Actions (workflow "Catálogo de aulas"), em duas fases:
 *
 *   CATALOG_PHASE=content  gera o que falta de cada tema (roteiro com Sonnet +
 *                          mathjs; flashcards e questões com Haiku), grava como
 *                          rascunho e lista as falas sem áudio em pending.json.
 *   CATALOG_PHASE=publish  sobe os áudios gravados (mp3) para o Storage e
 *                          publica as aulas que têm roteiro e áudio.
 *
 * O uso de IA vai para ai_usage sem aluno (user_id nulo). O log mostra só
 * slugs, códigos e números.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expect, it } from "vitest";
import { parseLessonScript, type LessonScript } from "@/components/whiteboard/schema";
import { callClaude } from "@/lib/ai/client";
import { generateFlashcards } from "@/lib/ai/flashcards";
import { generateLesson } from "@/lib/ai/lesson";
import { generateMaterial } from "@/lib/ai/materials";
import { modelFor } from "@/lib/ai/models";
import { estimateCostUsd, type TokenUsage } from "@/lib/ai/pricing";
import { generateQuestions } from "@/lib/ai/questions";
import { CLOSING_LINES, CLOSING_SLUG, closingPath, closingsVersion } from "@/lib/catalog/closings";
import { CATALOG_TOPICS, type CatalogTopic } from "@/lib/catalog/topics";

const OUT = process.env.CATALOG_OUT ?? "catalog-out";
const PHASE = process.env.CATALOG_PHASE;
const ONLY = (process.env.CATALOG_ONLY ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
// Regerar o roteiro (e a voz) dos temas de CATALOG_ONLY, mesmo já publicados
// (ex.: aulas antigas de ~2 min no novo tamanho). Exige CATALOG_ONLY.
const REGEN = process.env.CATALOG_REGEN === "true" && ONLY.length > 0;
// No máximo N temas com trabalho por rodada (um job do GitHub tem limite de tempo).
const MAX = Math.max(1, Number(process.env.CATALOG_MAX) || 40);
const CONCURRENCY = 4;
const BUCKET = "catalog-audio";

function admin() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Faltam SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
type Admin = ReturnType<typeof admin>;

type Row = {
  school_id: string;
  slug: string;
  script: unknown;
  audio: unknown;
  flashcards: unknown;
  questions: unknown;
  summary?: unknown;
};

async function pool<T>(items: T[], n: number, fn: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: n }, async () => {
      for (let item = queue.shift(); item; item = queue.shift()) await fn(item);
    }),
  );
}

const topics = (): CatalogTopic[] =>
  ONLY.length ? CATALOG_TOPICS.filter((t) => ONLY.includes(t.slug)) : [...CATALOG_TOPICS];

async function schools(db: Admin): Promise<{ all: string[]; main: string }> {
  const { data, error } = await db.from("schools").select("id, is_default");
  if (error || !data?.length) throw new Error(`escolas: ${error?.code ?? "nenhuma"}`);
  const main = data.find((s) => s.is_default)?.id ?? data[0]?.id;
  return { all: data.map((s) => String(s.id)), main: String(main) };
}

async function content(db: Admin) {
  const { all, main } = await schools(db);
  const { data, error } = await db.from("catalog_lessons").select("*").eq("school_id", main);
  if (error) {
    throw new Error(
      `catalog_lessons: ${error.code} (aplique a migração 20261204000100_catalog_lessons.sql)`,
    );
  }
  const existing = new Map((data as Row[]).map((r) => [r.slug, r]));
  // Coluna do resumo (migração 20261204000200). Sem ela, os resumos ficam para depois.
  const hasSummary = (data as Row[]).length === 0 || "summary" in ((data as Row[])[0] ?? {});
  if (!hasSummary)
    console.log("catalogo: sem a coluna summary (aplique a migração 0200); resumos pulados");
  let spent = 0;
  const record = async (model: string, usage: TokenUsage, feature: string) => {
    spent += estimateCostUsd(model, usage);
    await db.from("ai_usage").insert({
      user_id: null,
      school_id: main,
      feature,
      model,
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
      cache_read_tokens: usage.cacheReadTokens,
      cache_write_tokens: usage.cacheWriteTokens,
      cost_usd: estimateCostUsd(model, usage),
    });
  };

  const pending: { slug: string; says: string[] }[] = [];
  // Só os temas com algo a fazer, até MAX por rodada; o resto fica para a próxima.
  const needsWork = (topic: CatalogTopic) => {
    const row = existing.get(topic.slug);
    return (
      REGEN ||
      !row ||
      !parseLessonScript(row.script).ok ||
      !row.audio ||
      !row.flashcards ||
      !row.questions ||
      (hasSummary && !row.summary)
    );
  };
  const todo = topics().filter(needsWork);
  const list = todo.slice(0, MAX);
  if (todo.length > list.length) {
    console.log(`catalogo: ${todo.length - list.length} temas ficam para a próxima rodada`);
  }
  await pool(list, CONCURRENCY, async (topic) => {
    const row = existing.get(topic.slug);
    const position = CATALOG_TOPICS.indexOf(topic);
    const patch: Record<string, unknown> = {};
    let script: LessonScript | null = null;
    const parsed = row && !REGEN ? parseLessonScript(row.script) : null;
    if (parsed?.ok) script = parsed.script;

    if (!script) {
      const r = await generateLesson(
        { topic: topic.request, grade: topic.grade, length: topic.length },
        modelFor("default"),
        { call: callClaude, record: (m, u) => record(m, u, "lesson") },
      );
      if (!r.ok || r.status !== "ok") {
        console.log(`catalogo[${topic.slug}]: roteiro falhou (${r.ok ? r.status : r.code})`);
        return;
      }
      script = r.script;
      patch.script = script;
      patch.model = r.model;
      patch.audio = null; // roteiro novo: áudio antigo não vale mais
      console.log(
        `catalogo[${topic.slug}]: roteiro ok, ${script.steps.length} passos, ${r.attempts} tentativa(s)`,
      );
    }

    if (!row?.flashcards) {
      const r = await generateFlashcards(
        { topic: topic.request, grade: topic.grade },
        modelFor("fast"),
        {
          call: callClaude,
          record: (m, u) => record(m, u, "flashcards"),
        },
      );
      if (r.ok && r.status === "ok") patch.flashcards = r.cards;
      console.log(
        `catalogo[${topic.slug}]: flashcards ${r.ok && r.status === "ok" ? r.cards.length : "falhou"}`,
      );
    }

    if (!row?.questions) {
      const r = await generateQuestions(
        { topic: topic.request, level: "medium", grade: topic.grade },
        modelFor("fast"),
        { call: callClaude, record: (m, u) => record(m, u, "questions") },
      );
      if (r.ok && r.status === "ok") {
        patch.questions = r.questions.map(({ statement, options, correct, explanation }) => ({
          statement,
          options,
          correct,
          explanation,
        }));
      }
      console.log(
        `catalogo[${topic.slug}]: questões ${r.ok && r.status === "ok" ? r.questions.length : "falhou"}`,
      );
    }

    if (hasSummary && !row?.summary) {
      const r = await generateMaterial(
        { kind: "summary", topic: topic.request, grade: topic.grade, style: "step_by_step" },
        modelFor("default"),
        { call: callClaude, record: (m, u) => record(m, u, "material") },
      );
      if (r.ok && r.status === "ok") patch.summary = r.material.content;
      console.log(`catalogo[${topic.slug}]: resumo ${r.ok && r.status === "ok" ? "ok" : "falhou"}`);
    }

    const base = {
      slug: topic.slug,
      track: topic.track,
      grade: topic.grade,
      title: topic.title,
      position,
    };
    for (const school_id of all) {
      const write = row
        ? db
            .from("catalog_lessons")
            .update({ ...base, ...patch })
            .eq("school_id", school_id)
            .eq("slug", topic.slug)
        : db
            .from("catalog_lessons")
            .upsert(
              { school_id, ...base, status: "draft", ...patch },
              { onConflict: "school_id,slug" },
            );
      const { error: werr } = await write;
      if (werr) console.log(`catalogo[${topic.slug}]: falha ao gravar (${werr.code})`);
    }

    const audioMissing = !row?.audio || "audio" in patch;
    if (audioMissing) pending.push({ slug: topic.slug, says: script.steps.map((s) => s.say) });
  });

  // Frases de encerramento: gravadas uma vez por versão do texto.
  const { data: closingFiles } = await db.storage
    .from(BUCKET)
    .list(`${CLOSING_SLUG}/${closingsVersion()}`, { limit: 100 });
  if ((closingFiles?.length ?? 0) < CLOSING_LINES.length) {
    pending.push({ slug: CLOSING_SLUG, says: [...CLOSING_LINES] });
    console.log(`catalogo[${CLOSING_SLUG}]: ${CLOSING_LINES.length} frases para gravar`);
  }

  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "pending.json"), JSON.stringify(pending));
  console.log(
    `catalogo: ${list.length} temas, ${pending.length} sem áudio, custo US$ ${spent.toFixed(3)}`,
  );
}

async function publish(db: Admin) {
  const { all } = await schools(db);
  const manifestPath = join(OUT, "audio", "manifest.json");
  const manifest: Record<string, { voice: string; steps: { file: string; ms: number }[] }> =
    existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};

  await db.storage.createBucket(BUCKET, { public: true }).catch(() => undefined);
  const stamp = Date.now().toString(36);

  await pool(Object.entries(manifest), CONCURRENCY, async ([slug, rec]) => {
    if (slug === CLOSING_SLUG) {
      // Caminho fixo por versão do texto (o navegador calcula o mesmo caminho).
      let ok = 0;
      for (const [i, step] of rec.steps.entries()) {
        const local = join(OUT, "audio", slug, step.file.replace(/\.wav$/, ".mp3"));
        const { error } = await db.storage
          .from(BUCKET)
          .upload(closingPath(i), readFileSync(local), { contentType: "audio/mpeg", upsert: true });
        if (error) console.log(`publicar[${slug}]: upload falhou (${error.name})`);
        else ok++;
      }
      console.log(`publicar[${slug}]: ${ok} frases`);
      return;
    }
    const steps: { path: string; ms: number }[] = [];
    for (const step of rec.steps) {
      const mp3 = step.file.replace(/\.wav$/, ".mp3");
      const local = join(OUT, "audio", slug, mp3);
      // Caminho novo a cada gravação: o navegador nunca usa um áudio velho do cache.
      const path = `${slug}/${stamp}/${mp3}`;
      const { error } = await db.storage
        .from(BUCKET)
        .upload(path, readFileSync(local), { contentType: "audio/mpeg", upsert: true });
      if (error) {
        console.log(`publicar[${slug}]: upload falhou (${error.name})`);
        return;
      }
      steps.push({ path, ms: step.ms });
    }
    for (const school_id of all) {
      const { error } = await db
        .from("catalog_lessons")
        .update({ audio: { voice: rec.voice, steps }, status: "published" })
        .eq("school_id", school_id)
        .eq("slug", slug)
        .not("script", "is", null);
      if (error) console.log(`publicar[${slug}]: falha ao gravar (${error.code})`);
    }
    console.log(`publicar[${slug}]: ${steps.length} falas`);
  });

  const { count } = await db
    .from("catalog_lessons")
    .select("slug", { count: "exact", head: true })
    .eq("status", "published");
  console.log(`catalogo: ${count ?? 0} aulas publicadas (somando escolas)`);
}

it.runIf(PHASE === "content" || PHASE === "publish")(`catálogo: fase ${PHASE}`, async () => {
  const db = admin();
  if (PHASE === "content") await content(db);
  else await publish(db);
  expect(true).toBe(true);
});
