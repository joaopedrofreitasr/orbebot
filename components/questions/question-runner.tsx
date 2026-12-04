"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { RichText } from "@/components/chat/rich-text";
import { Mascot } from "@/components/ui/mascot";
import { messages } from "@/lib/i18n/pt-BR";
import { answerQuestion, saveMistakeCard } from "@/lib/questions/actions";
import { formatDuration, LETTERS } from "@/lib/questions/format";
import { cn } from "@/lib/utils";

const t = messages.questions;

export type QuestionResult = {
  answer: number;
  isCorrect: boolean;
  correctIndex: number;
  explanation: string;
  timeMs: number;
};

export type RunnerQuestion = {
  id: string;
  statement: string;
  options: string[];
  /** null = ainda sem resposta (o gabarito não veio do servidor). */
  result: QuestionResult | null;
};

type Level = keyof typeof t.levels;

/**
 * Uma questão por vez: o aluno escolhe a alternativa e responde; o servidor
 * grava, corrige e só então devolve o gabarito e a explicação do Orbe.
 * `children` vai na coluna da direita, abaixo do placar.
 */
export function QuestionRunner({
  topic,
  level,
  questions,
  children,
}: {
  topic: string;
  level: Level;
  questions: RunnerQuestion[];
  children?: ReactNode;
}) {
  const router = useRouter();
  const [results, setResults] = useState<Record<string, QuestionResult>>(() =>
    Object.fromEntries(questions.flatMap((q) => (q.result ? [[q.id, q.result]] : []))),
  );
  const firstOpen = questions.findIndex((q) => !q.result);
  const [index, setIndex] = useState(firstOpen === -1 ? questions.length : firstOpen);
  const [choice, setChoice] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cardSaved, setCardSaved] = useState<Record<string, boolean>>({});
  const [pending, startTransition] = useTransition();
  const shownAt = useRef(0);
  const explanationRef = useRef<HTMLDivElement>(null);

  const total = questions.length;
  const finished = index >= total;
  const current = finished ? null : questions[index];
  const result = current ? results[current.id] : undefined;
  const answered = Object.values(results);
  const hits = answered.filter((r) => r.isCorrect).length;
  const misses = answered.length - hits;
  const avg = answered.length
    ? answered.reduce((sum, r) => sum + r.timeMs, 0) / answered.length
    : 0;

  // Começa a contar o tempo quando a questão aparece.
  useEffect(() => {
    shownAt.current = performance.now();
  }, [index]);

  const submit = useCallback(() => {
    if (!current || result || choice === null || pending) return;
    const elapsed = performance.now() - shownAt.current;
    startTransition(async () => {
      const res = await answerQuestion(current.id, choice, elapsed).catch(() => ({
        ok: false as const,
      }));
      if (!res.ok) {
        setError(t.saveError);
        return;
      }
      setResults((r) => ({
        ...r,
        [current.id]: {
          answer: res.answer,
          isCorrect: res.isCorrect,
          correctIndex: res.correctIndex,
          explanation: res.explanation,
          timeMs: Math.round(elapsed),
        },
      }));
      requestAnimationFrame(() => explanationRef.current?.focus());
    });
  }, [current, result, choice, pending]);

  const go = (i: number) => {
    setIndex(Math.max(0, Math.min(total, i)));
    setChoice(null);
    setError(null);
  };

  // Fim do conjunto: atualiza o domínio por tema (servidor).
  useEffect(() => {
    if (finished && answered.length > 0) router.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  // Teclado: A–D (ou 1–4) escolhem, Enter responde.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (!current || result) return;
      const key = e.key.toUpperCase();
      const byLetter = LETTERS.indexOf(key as (typeof LETTERS)[number]);
      const byNumber = /^[1-6]$/.test(key) ? Number(key) - 1 : -1;
      const pick = byLetter >= 0 ? byLetter : byNumber;
      if (pick >= 0 && pick < current.options.length) {
        e.preventDefault();
        setChoice(pick);
      } else if (e.key === "Enter" && choice !== null && !target?.closest("button, a")) {
        e.preventDefault();
        submit();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, result, choice, submit]);

  const saveCard = (questionId: string) => {
    startTransition(async () => {
      const res = await saveMistakeCard(questionId).catch(() => ({ ok: false }));
      if (res.ok) setCardSaved((s) => ({ ...s, [questionId]: true }));
      else setError(t.saveError);
    });
  };

  const liveHref = `/aula?tema=${encodeURIComponent(topic)}`;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section aria-label={t.title} className="flex min-w-0 flex-col gap-4">
        {/* Progresso: um segmento por questão (cor + texto para leitores de tela). */}
        <div className="flex items-center gap-3.5 text-[13px] text-muted">
          <span className="shrink-0 tabular-nums">
            {t.questionOf(Math.min(index + 1, total), total)}
          </span>
          <ol aria-label={t.progress} className="flex flex-1 gap-1">
            {questions.map((q, i) => {
              const r = results[q.id];
              const status =
                i === index
                  ? t.statusCurrent
                  : r
                    ? r.isCorrect
                      ? t.statusCorrect
                      : t.statusWrong
                    : t.statusPending;
              return (
                <li key={q.id} className="flex-1">
                  <button
                    type="button"
                    onClick={() => go(i)}
                    aria-label={t.goTo(i + 1, status)}
                    aria-current={i === index ? "step" : undefined}
                    className="block w-full py-2"
                  >
                    <span
                      className={cn(
                        "block h-[5px] rounded-[3px]",
                        i === index
                          ? "bg-text"
                          : r
                            ? r.isCorrect
                              ? "bg-[#3ddc84]"
                              : "bg-[#ff6b6b]"
                            : "bg-border",
                      )}
                    />
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        {finished || !current ? (
          <div className="flex flex-col items-center gap-4 rounded-3xl border border-border bg-panel px-6 py-12 text-center">
            <Mascot size={96} />
            <h2 className="text-xl font-semibold">{t.doneTitle}</h2>
            <p className="text-sm text-muted">{t.doneText(hits, total)}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {misses > 0 && (
                <Link
                  href="/flashcards"
                  className="inline-flex min-h-11 items-center rounded-pill bg-text px-5 text-sm font-semibold text-bg"
                >
                  {t.reviewMistakes}
                </Link>
              )}
              <Link
                href={`/questoes?tema=${encodeURIComponent(topic)}`}
                className="inline-flex min-h-11 items-center rounded-pill border border-border px-5 text-sm hover:border-border-strong"
              >
                {t.newSet}
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-[18px] rounded-3xl border border-border bg-panel px-5 py-6 md:px-7">
              <div className="text-[18px] leading-[1.55] md:text-[20px]">
                <RichText text={current.statement} />
              </div>
              <div role="radiogroup" aria-label={t.optionsLabel} className="flex flex-col gap-2.5">
                {current.options.map((opt, i) => {
                  const isChoice = result ? result.answer === i : choice === i;
                  const isRight = result?.correctIndex === i;
                  const isWrongPick = result && isChoice && !isRight;
                  return (
                    <button
                      key={i}
                      type="button"
                      role="radio"
                      aria-checked={isChoice}
                      disabled={Boolean(result) || pending}
                      onClick={() => setChoice(i)}
                      className={cn(
                        "flex min-h-14 items-center gap-3.5 rounded-2xl border px-4 text-left text-[16px] md:text-[17px]",
                        isRight
                          ? "border-[#1f6b43] bg-[#0c1812]"
                          : isWrongPick
                            ? "border-[#6b2f2f] bg-[#1a1010]"
                            : isChoice
                              ? "border-text bg-[#1d1d21]"
                              : "border-border bg-[#0e0e10] enabled:hover:border-border-strong",
                        result && !isRight && !isWrongPick && "opacity-70",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "grid size-[30px] shrink-0 place-items-center rounded-full text-[13px]",
                          isRight
                            ? "bg-[#3ddc84] font-bold text-[#04180d]"
                            : isWrongPick
                              ? "bg-[#ff6b6b] font-bold text-[#1a0505]"
                              : isChoice
                                ? "bg-text font-bold text-bg"
                                : "border border-[#3a3a41] text-[#a1a1aa]",
                        )}
                      >
                        {isRight ? <Check className="size-4" /> : LETTERS[i]}
                      </span>
                      <span className="sr-only">{LETTERS[i]}: </span>
                      <span className="flex-1 py-2">
                        <RichText text={opt} />
                      </span>
                      {isWrongPick && (
                        <span className="text-[13px] text-[#ffb4a8]">{t.yourAnswer}</span>
                      )}
                      {isRight && (
                        <span className="text-[13px] text-[#8ee6b4]">
                          {result?.answer === i
                            ? `${t.yourAnswer} · ${t.correctAnswer}`
                            : t.correctAnswer}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {!result && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="hidden text-[13px] text-muted md:block">{t.keyHint}</p>
                  <button
                    type="button"
                    onClick={submit}
                    disabled={choice === null || pending}
                    className="ml-auto inline-flex min-h-12 items-center rounded-pill bg-text px-6 text-sm font-semibold text-bg disabled:opacity-40"
                  >
                    {pending ? t.answering : t.answer}
                  </button>
                </div>
              )}
            </div>

            {result && (
              <div
                ref={explanationRef}
                tabIndex={-1}
                aria-live="polite"
                className="flex gap-4 rounded-[20px] border border-[#2a2a30] bg-[linear-gradient(135deg,#17171b,#0f0f11)] p-5 outline-none"
              >
                <Mascot size={52} className="hidden shrink-0 sm:block" />
                <div className="flex min-w-0 flex-col gap-2.5 text-[15px] leading-[1.6] text-[#d4d4d8]">
                  <p>
                    <b className="font-semibold text-white">
                      {result.isCorrect ? t.rightTitle : t.explains}
                    </b>
                  </p>
                  <RichText text={result.explanation} />
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={liveHref}
                      className="inline-flex min-h-11 items-center rounded-pill border border-[#33333a] px-4 text-[13px] hover:border-border-strong"
                    >
                      {t.seeOnBoard}
                    </Link>
                    {!result.isCorrect &&
                      (cardSaved[current.id] ? (
                        <span
                          role="status"
                          className="inline-flex min-h-11 items-center text-[13px] text-[#8ee6b4]"
                        >
                          {t.mistakeCardSaved}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => saveCard(current.id)}
                          className="inline-flex min-h-11 items-center rounded-pill border border-[#33333a] px-4 text-[13px] hover:border-border-strong"
                        >
                          {t.mistakeCard}
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            )}

            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}

            <div className="flex justify-between gap-2.5">
              <button
                type="button"
                onClick={() => go(index - 1)}
                disabled={index === 0}
                className="inline-flex min-h-12 items-center rounded-pill border border-[#33333a] px-5 text-sm disabled:opacity-40"
              >
                {t.previous}
              </button>
              {result && (
                <button
                  type="button"
                  onClick={() => {
                    const nextOpen = questions.findIndex((q, i) => i > index && !results[q.id]);
                    const anyOpen = questions.findIndex((q) => !results[q.id]);
                    go(nextOpen >= 0 ? nextOpen : anyOpen >= 0 ? anyOpen : total);
                  }}
                  className="inline-flex min-h-12 items-center rounded-pill bg-text px-6 text-sm font-semibold text-bg"
                >
                  {answered.length >= total ? t.finish : t.next}
                </button>
              )}
            </div>
          </>
        )}
      </section>

      <aside className="flex flex-col gap-4">
        <section className="flex flex-col gap-2 rounded-[20px] border border-border bg-panel p-5 text-sm leading-normal text-[#c9c9cf]">
          <h2 className="text-[15px] font-semibold text-text">{t.score}</h2>
          <p className="flex justify-between">
            <span>{t.hits}</span>
            <b className="text-[#3ddc84]">{hits}</b>
          </p>
          <p className="flex justify-between">
            <span>{t.misses}</span>
            <b className="text-[#ff6b6b]">{misses}</b>
          </p>
          <p className="flex justify-between">
            <span>{t.avgTime}</span>
            <b>{answered.length ? formatDuration(avg) : "—"}</b>
          </p>
          <p className="mt-2 text-xs text-muted">
            {t.levelPill(t.levels[level])} · {t.examNote}
          </p>
        </section>
        {children}
      </aside>
    </div>
  );
}
