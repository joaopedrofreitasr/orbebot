import "server-only";
import { z } from "zod";
import { CATALOG_TOPICS, CATALOG_TRACKS, normalizeTitle } from "@/lib/catalog/topics";
import { createClient } from "@/lib/supabase/server";
import {
  achievements,
  bestCorrectRun,
  dayKey,
  defaultTrack,
  isDone,
  orbeHint,
  shiftDay,
  statsByTopic,
  studyStreak,
  topicSlugFor,
  trackProgress,
  weekTime,
} from "./compute";

/**
 * Leitura dos dados de estudo do aluno (RLS: só os dele) e cálculos usados
 * pelas telas de Progresso e Início.
 */

const setRows = z.array(z.object({ id: z.uuid(), topic: z.string(), created_at: z.string() }));
const questionRows = z.array(z.object({ id: z.uuid(), set_id: z.uuid() }));
const attemptRows = z.array(
  z.object({ question_id: z.uuid(), is_correct: z.boolean(), created_at: z.string() }),
);
const reviewRows = z.array(z.object({ reviewed_at: z.string(), rating: z.string() }));
const sessionRows = z.array(z.object({ started_at: z.string(), duration_seconds: z.number() }));
const deckRows = z.array(z.object({ title: z.string(), created_at: z.string() }));
const materialRows = z.array(
  z.object({ id: z.uuid(), kind: z.string(), topic: z.string(), created_at: z.string() }),
);

function parse<T>(schema: z.ZodType<T[]>, data: unknown): T[] {
  const r = schema.safeParse(data ?? []);
  return r.success ? r.data : [];
}

export async function loadProgress(opts: { grade: number | null; track?: string }) {
  const supabase = await createClient();
  const now = new Date();
  const since = new Date(now.getTime() - 120 * 86_400_000).toISOString();

  const [sets, questions, attempts, reviews, reviewCount, sessions, decks, materials, due] =
    await Promise.all([
      supabase
        .from("question_sets")
        .select("id, topic, created_at")
        .limit(1000)
        .then((r) => parse(setRows, r.data)),
      supabase
        .from("questions")
        .select("id, set_id")
        .limit(10000)
        .then((r) => parse(questionRows, r.data)),
      supabase
        .from("attempts")
        .select("question_id, is_correct, created_at")
        .order("created_at", { ascending: true })
        .limit(10000)
        .then((r) => parse(attemptRows, r.data)),
      supabase
        .from("reviews")
        .select("reviewed_at, rating")
        .gte("reviewed_at", since)
        .limit(5000)
        .then((r) => parse(reviewRows, r.data)),
      supabase
        .from("reviews")
        .select("id", { count: "exact", head: true })
        .then((r) => r.count ?? 0),
      supabase
        .from("study_sessions")
        .select("started_at, duration_seconds")
        .gte("started_at", since)
        .limit(5000)
        .then((r) => parse(sessionRows, r.data)),
      supabase
        .from("decks")
        .select("title, created_at")
        .eq("source_kind", "lesson")
        .limit(500)
        .then((r) => parse(deckRows, r.data)),
      supabase
        .from("materials")
        .select("id, kind, topic, created_at")
        .order("created_at", { ascending: false })
        .limit(300)
        .then((r) => parse(materialRows, r.data)),
      supabase
        .from("card_states")
        .select("card_id", { count: "exact", head: true })
        .lte("due_at", now.toISOString())
        .then((r) => r.count ?? 0),
    ]);

  // Vale a primeira resposta de cada questão.
  const topicOfSet = new Map(sets.map((s) => [s.id, s.topic]));
  const topicOfQuestion = new Map(questions.map((q) => [q.id, topicOfSet.get(q.set_id)]));
  const seen = new Set<string>();
  const first = attempts.filter((a) => !seen.has(a.question_id) && seen.add(a.question_id));
  const answers = first.flatMap((a) => {
    const topic = topicOfQuestion.get(a.question_id);
    return topic ? [{ topic, isCorrect: a.is_correct, at: a.created_at }] : [];
  });

  const stats = statsByTopic(answers, CATALOG_TOPICS);
  const watched = new Set(
    decks.flatMap((d) => {
      const slug = topicSlugFor(d.title, CATALOG_TOPICS);
      return slug ? [slug] : [];
    }),
  );

  const trackSlug =
    CATALOG_TRACKS.find((x) => x.slug === opts.track)?.slug ??
    defaultTrack(CATALOG_TOPICS, stats, opts.grade);
  const trackInfo = CATALOG_TRACKS.find((x) => x.slug === trackSlug) ?? CATALOG_TRACKS[0];
  const track = trackProgress(
    CATALOG_TOPICS.filter((x) => x.track === trackInfo.slug),
    stats,
    watched,
  );

  const activity = [
    ...attempts.map((a) => new Date(a.created_at)),
    ...reviews.map((r) => new Date(r.reviewed_at)),
    ...sessions.filter((s) => s.duration_seconds >= 30).map((s) => new Date(s.started_at)),
  ];
  const streak = studyStreak(activity, now);
  const week = weekTime(
    sessions.map((s) => ({ startedAt: new Date(s.started_at), seconds: s.duration_seconds })),
    now,
  );
  const hits = first.filter((a) => a.is_correct).length;
  const badges = achievements({
    streak,
    answered: first.length,
    run: bestCorrectRun(attempts.map((a) => a.is_correct)),
    cards: reviewCount,
    topics: CATALOG_TOPICS.filter((x) => isDone(stats.get(x.slug))).length,
  });

  // Semana (últimos 7 dias, no fuso do Brasil).
  const weekStart = shiftDay(dayKey(now), -6);
  const inWeek = (iso: string) => dayKey(new Date(iso)) >= weekStart;
  const weekAnswers = answers.filter((a) => inWeek(a.at));
  const weekReviews = reviews.filter((r) => inWeek(r.reviewed_at));
  const wrongByTopic = new Map<string, number>();
  for (const a of weekAnswers) {
    if (!a.isCorrect) wrongByTopic.set(a.topic, (wrongByTopic.get(a.topic) ?? 0) + 1);
  }
  const mostWrong = [...wrongByTopic.entries()].sort((a, b) => b[1] - a[1])[0];

  // Último tema estudado (questões, aula pronta ou material).
  const recent = [
    ...sets.map((s) => ({ topic: s.topic, at: s.created_at })),
    ...decks.map((d) => ({ topic: d.title, at: d.created_at })),
    ...materials.map((m) => ({ topic: m.topic, at: m.created_at })),
  ].sort((a, b) => b.at.localeCompare(a.at))[0];

  const summaryFor = (topic: string) => {
    const wanted = normalizeTitle(topic);
    return (
      materials.find((m) => m.kind === "summary" && normalizeTitle(m.topic) === wanted) ?? null
    );
  };

  return {
    tracks: CATALOG_TRACKS,
    trackInfo,
    track,
    hint: orbeHint(track),
    stats,
    watched,
    streak,
    week,
    badges,
    totals: { answered: first.length, hits, cardsReviewed: reviewCount },
    weekTotals: {
      answered: weekAnswers.length,
      reviews: weekReviews.length,
      reviewsRight: weekReviews.filter((r) => r.rating !== "again").length,
    },
    due,
    mostWrong: mostWrong ? { topic: mostWrong[0], count: mostWrong[1] } : null,
    lastTopic: recent?.topic ?? null,
    summaryFor,
  };
}

export type ProgressData = Awaited<ReturnType<typeof loadProgress>>;
