import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { Achievements } from "@/components/progress/achievements";
import { TrackView } from "@/components/progress/track-view";
import { WeekChart } from "@/components/progress/week-chart";
import { requireStudent } from "@/lib/auth/session";
import { CATALOG_TOPICS, CATALOG_TRACKS } from "@/lib/catalog/topics";
import { messages } from "@/lib/i18n/pt-BR";
import {
  achievements,
  bestCorrectRun,
  defaultTrack,
  isDone,
  orbeHint,
  statsByTopic,
  studyStreak,
  topicSlugFor,
  trackProgress,
  weekTime,
} from "@/lib/progress/compute";
import { createClient } from "@/lib/supabase/server";

const t = messages.progress;

export const metadata: Metadata = { title: `${messages.nav.progress} · Orbe` };

const setRows = z.array(z.object({ id: z.uuid(), topic: z.string() }));
const questionRows = z.array(z.object({ id: z.uuid(), set_id: z.uuid() }));
const attemptRows = z.array(
  z.object({ question_id: z.uuid(), is_correct: z.boolean(), created_at: z.string() }),
);
const reviewRows = z.array(z.object({ reviewed_at: z.string() }));
const sessionRows = z.array(z.object({ started_at: z.string(), duration_seconds: z.number() }));
const deckRows = z.array(z.object({ title: z.string() }));

/** Progresso. `?trilha=<slug>` escolhe a trilha mostrada. */
export default function ProgressPage({ searchParams }: PageProps<"/progresso">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <ProgressLoader searchParams={searchParams} />
    </Suspense>
  );
}

function parse<T>(schema: z.ZodType<T>, data: unknown): T | [] {
  const r = schema.safeParse(data ?? []);
  return r.success ? r.data : [];
}

async function ProgressLoader({
  searchParams,
}: {
  searchParams: PageProps<"/progresso">["searchParams"];
}) {
  const { trilha } = await searchParams;
  const student = await requireStudent();
  const supabase = await createClient();
  const now = new Date();
  const since = new Date(now.getTime() - 120 * 86_400_000).toISOString();

  // RLS: tudo aqui é só do próprio aluno.
  const [setsRes, questionsRes, attemptsRes, reviewsRes, reviewCount, sessionsRes, decksRes] =
    await Promise.all([
      supabase.from("question_sets").select("id, topic").limit(1000),
      supabase.from("questions").select("id, set_id").limit(10000),
      supabase
        .from("attempts")
        .select("question_id, is_correct, created_at")
        .order("created_at", { ascending: true })
        .limit(10000),
      supabase.from("reviews").select("reviewed_at").gte("reviewed_at", since).limit(5000),
      supabase.from("reviews").select("id", { count: "exact", head: true }),
      supabase
        .from("study_sessions")
        .select("started_at, duration_seconds")
        .gte("started_at", since)
        .limit(5000),
      supabase.from("decks").select("title").eq("source_kind", "lesson").limit(500),
    ]);

  const sets = parse(setRows, setsRes.data);
  const questions = parse(questionRows, questionsRes.data);
  const attempts = parse(attemptRows, attemptsRes.data);
  const reviews = parse(reviewRows, reviewsRes.data);
  const sessions = parse(sessionRows, sessionsRes.data);
  const decks = parse(deckRows, decksRes.data);

  // Vale a primeira resposta de cada questão.
  const topicOfSet = new Map(sets.map((s) => [s.id, s.topic]));
  const topicOfQuestion = new Map(questions.map((q) => [q.id, topicOfSet.get(q.set_id)]));
  const seen = new Set<string>();
  const first = attempts.filter((a) => !seen.has(a.question_id) && seen.add(a.question_id));
  const answers = first.flatMap((a) => {
    const topic = topicOfQuestion.get(a.question_id);
    return topic ? [{ topic, isCorrect: a.is_correct }] : [];
  });

  const stats = statsByTopic(answers, CATALOG_TOPICS);
  const watched = new Set(
    decks.flatMap((d) => {
      const slug = topicSlugFor(d.title, CATALOG_TOPICS);
      return slug ? [slug] : [];
    }),
  );

  const trackSlug =
    CATALOG_TRACKS.find((x) => x.slug === trilha)?.slug ??
    defaultTrack(CATALOG_TOPICS, stats, student.grade);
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
  const doneTopics = CATALOG_TOPICS.filter((x) => isDone(stats.get(x.slug))).length;
  const badges = achievements({
    streak,
    answered: first.length,
    run: bestCorrectRun(attempts.map((a) => a.is_correct)),
    cards: reviewCount.count ?? 0,
    topics: doneTopics,
  });

  const numbers = [
    { value: String(streak), label: t.stats.streak },
    { value: String(first.length), label: t.stats.answered },
    {
      value: first.length ? `${Math.round((hits / first.length) * 100)}%` : "—",
      label: t.stats.accuracy,
    },
    { value: String(reviewCount.count ?? 0), label: t.stats.cards },
  ];

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.01em]">{t.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.subtitle}</p>
        </div>
        <span className="inline-flex min-h-11 items-center rounded-pill bg-primary-bg px-[18px] text-[13px] font-semibold text-primary-fg">
          {t.subject}
        </span>
      </header>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {numbers.map((n) => (
          <div
            key={n.label}
            className="flex flex-col-reverse gap-0.5 rounded-card border border-border bg-panel px-5 py-4"
          >
            <dt className="text-[13px] text-muted">{n.label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{n.value}</dd>
          </div>
        ))}
      </dl>

      <TrackView
        tracks={CATALOG_TRACKS}
        trackSlug={trackInfo.slug}
        trackName={trackInfo.title}
        topics={track}
        hint={orbeHint(track)}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <WeekChart days={week} />
        <Achievements earned={badges.earned} next={badges.next} />
      </div>
    </div>
  );
}
