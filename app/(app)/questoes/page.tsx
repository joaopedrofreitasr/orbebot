import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { StudyTimer } from "@/components/progress/study-timer";
import { z } from "zod";
import { GenerateSet } from "@/components/questions/generate-set";
import { QuestionRunner, type RunnerQuestion } from "@/components/questions/question-runner";
import { requireStudent } from "@/lib/auth/session";
import { messages } from "@/lib/i18n/pt-BR";
import { masteryByTopic } from "@/lib/questions/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

const t = messages.questions;

export const metadata: Metadata = { title: `${t.title} · Orbe` };

const levelSchema = z.enum(["easy", "medium", "hard"]);
const setRows = z.array(z.object({ id: z.uuid(), topic: z.string(), level: levelSchema }));
const questionRows = z.array(
  z.object({
    id: z.uuid(),
    set_id: z.uuid(),
    statement: z.string(),
    options: z.array(z.string()),
    correct_index: z.number().int(),
    explanation: z.string(),
  }),
);
const attemptRows = z.array(
  z.object({
    question_id: z.uuid(),
    answer: z.number().int(),
    is_correct: z.boolean(),
    time_ms: z.number().int().nullable(),
  }),
);

/** Questões. `?s=<id>` abre um conjunto; `?tema=` abre o gerador já preenchido. */
export default function QuestionsPage({ searchParams }: PageProps<"/questoes">) {
  return (
    <>
      <StudyTimer kind="questions" />
      <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
        <QuestionsLoader searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function QuestionsLoader({
  searchParams,
}: {
  searchParams: PageProps<"/questoes">["searchParams"];
}) {
  const params = await searchParams;
  const requested = z.uuid().safeParse(params.s);
  const prefill = typeof params.tema === "string" ? params.tema.slice(0, 120) : "";
  await requireStudent();
  const supabase = await createClient();

  // RLS: o aluno só lê os próprios conjuntos, questões e tentativas.
  const [setsRes, questionsRes, attemptsRes] = await Promise.all([
    supabase
      .from("question_sets")
      .select("id, topic, level")
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("questions")
      .select("id, set_id, statement, options, correct_index, explanation")
      .order("position", { ascending: true })
      .limit(500),
    supabase
      .from("attempts")
      .select("question_id, answer, is_correct, time_ms")
      .order("created_at", { ascending: true })
      .limit(3000),
  ]);
  const sets = setRows.safeParse(setsRes.data ?? []);
  const questions = questionRows.safeParse(questionsRes.data ?? []);
  const attempts = attemptRows.safeParse(attemptsRes.data ?? []);
  const setList = sets.success ? sets.data : [];
  const questionList = questions.success ? questions.data : [];

  // Vale a primeira resposta de cada questão.
  const firstAttempt = new Map<string, z.infer<typeof attemptRows>[number]>();
  for (const a of attempts.success ? attempts.data : []) {
    if (!firstAttempt.has(a.question_id)) firstAttempt.set(a.question_id, a);
  }

  const topicOfSet = new Map(setList.map((s) => [s.id, s.topic]));
  const mastery = masteryByTopic(
    questionList.flatMap((q) => {
      const a = firstAttempt.get(q.id);
      const topic = topicOfSet.get(q.set_id);
      return a && topic ? [{ topic, isCorrect: a.is_correct }] : [];
    }),
  );

  const selected = setList.find((s) => requested.success && s.id === requested.data) ?? setList[0];
  // O gabarito e a explicação só vão para o navegador depois da resposta.
  const runnerQuestions: RunnerQuestion[] = selected
    ? questionList
        .filter((q) => q.set_id === selected.id)
        .map((q) => {
          const a = firstAttempt.get(q.id);
          return {
            id: q.id,
            statement: q.statement,
            options: q.options,
            result: a
              ? {
                  answer: a.answer,
                  isCorrect: a.is_correct,
                  correctIndex: q.correct_index,
                  explanation: q.explanation,
                  timeMs: a.time_ms ?? 0,
                }
              : null,
          };
        })
    : [];

  const recent = setList.slice(0, 6).map((s) => {
    const own = questionList.filter((q) => q.set_id === s.id);
    return {
      ...s,
      total: own.length,
      done: own.filter((q) => firstAttempt.has(q.id)).length,
    };
  });

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.01em]">{t.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selected && (
            <>
              <span className="inline-flex min-h-11 items-center rounded-pill border border-[#3a3a41] bg-[#1d1d21] px-4 text-[13px]">
                {t.topicPill(selected.topic)}
              </span>
              <span className="inline-flex min-h-11 items-center rounded-pill border border-border bg-panel px-4 text-[13px] text-[#a1a1aa]">
                {t.levelPill(t.levels[selected.level])}
              </span>
              <span className="inline-flex min-h-11 items-center rounded-pill border border-border bg-panel px-4 text-[13px] text-[#a1a1aa]">
                {t.countPill(runnerQuestions.length)}
              </span>
            </>
          )}
          <GenerateSet key={prefill} prefill={prefill} defaultLevel={selected?.level ?? "medium"} />
        </div>
      </header>

      {!selected ? (
        <p className="rounded-2xl border border-dashed border-[#33333a] px-5 py-6 text-sm text-muted">
          {t.empty}
        </p>
      ) : (
        <QuestionRunner
          key={selected.id}
          topic={selected.topic}
          level={selected.level}
          questions={runnerQuestions}
        >
          <section className="flex flex-col gap-3.5 rounded-[20px] border border-border bg-panel p-5">
            <h2 className="text-[15px] font-semibold">{t.mastery}</h2>
            {mastery.length === 0 ? (
              <p className="text-[13px] text-muted">{t.masteryEmpty}</p>
            ) : (
              <ul className="flex flex-col gap-3.5">
                {mastery.map((m) => {
                  const weak = m.percent < 50;
                  return (
                    <li key={m.topic} className="text-[13px]">
                      <div className="mb-1.5 flex justify-between gap-3">
                        <span className="truncate">{m.topic}</span>
                        <span className={weak ? "text-[#f5b942]" : "text-[#a1a1aa]"}>
                          {m.percent}%
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={m.topic}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={m.percent}
                        className="h-1.5 rounded-[3px] bg-border"
                      >
                        <div
                          className={cn("h-1.5 rounded-[3px]", weak ? "bg-[#f5b942]" : "bg-text")}
                          style={{ width: `${m.percent}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          {recent.length > 1 && (
            <nav
              aria-label={t.recent}
              className="flex flex-col gap-2 rounded-[20px] border border-border bg-panel p-5"
            >
              <h2 className="text-[15px] font-semibold">{t.recent}</h2>
              <ul className="flex flex-col gap-1">
                {recent.map((s) => (
                  <li key={s.id}>
                    <Link
                      href={`/questoes?s=${s.id}`}
                      aria-current={s.id === selected.id ? "page" : undefined}
                      className={cn(
                        "block rounded-xl px-3 py-2 text-[13px] hover:bg-panel-2",
                        s.id === selected.id && "bg-panel-2",
                      )}
                    >
                      <span className="block font-medium">
                        {s.topic} · {t.levels[s.level]}
                      </span>
                      <span className="text-muted">{t.setStats(s.done, s.total)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </QuestionRunner>
      )}
    </div>
  );
}
