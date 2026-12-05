"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { RichText } from "@/components/chat/rich-text";
import { Mascot } from "@/components/ui/mascot";
import { reviewCard } from "@/lib/flashcards/actions";
import { messages } from "@/lib/i18n/pt-BR";
import {
  intervalLabel,
  previewIntervals,
  RATINGS,
  type CardState,
  type Rating,
} from "@/lib/srs/sm2";
import { cn } from "@/lib/utils";

const t = messages.flashcards;

export type ReviewCard = {
  id: string;
  front: string;
  back: string;
  dueAt: string;
  state: CardState;
};

const EPOCH = new Date(0);

const RATING_STYLE: Record<Rating, string> = {
  again: "border-[#4a2a2a] bg-[#1a1010] text-[#ffb4a8]",
  hard: "border-[#4a3a1a] bg-[#181208] text-[#f5c97a]",
  good: "border-[#33333a] bg-[#141417] text-text",
  easy: "border-[#1f4a33] bg-[#0c1812] text-[#8ee6b4]",
};

/**
 * Sessão de revisão: mostra um cartão por vez, vira com clique ou espaço e
 * grava a resposta (1 a 4). "Errei" volta para o fim da fila desta sessão.
 */
export function ReviewSession({
  deckId,
  deckTitle,
  cards,
  studyAll,
}: {
  deckId: string;
  deckTitle: string;
  cards: ReviewCard[];
  studyAll: boolean;
}) {
  const router = useRouter();
  const [queue, setQueue] = useState(cards);
  const [flipped, setFlipped] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const total = cards.length;
  const current = queue[0];

  // Só os intervalos importam aqui (a data certa é calculada no servidor).
  const preview = useMemo(
    () => (current ? previewIntervals(current.state, EPOCH) : null),
    [current],
  );

  const rate = useCallback(
    (rating: Rating) => {
      if (!current || !flipped || pending || !preview) return;
      setError(null);
      startTransition(async () => {
        const res = await reviewCard(current.id, rating).catch(() => ({ ok: false }));
        if (!res.ok) {
          setError(t.saveError);
          return;
        }
        const next = preview[rating];
        setQueue((q) => {
          const rest = q.slice(1);
          return rating === "again" ? [...rest, { ...current, state: next }] : rest;
        });
        setReviewed((n) => n + (rating === "again" ? 0 : 1));
        setFlipped(false);
      });
    },
    [current, flipped, pending, preview],
  );

  // Fim da sessão: atualiza a contagem "para hoje" do menu.
  const done = total > 0 && queue.length === 0;
  useEffect(() => {
    if (done) router.refresh();
  }, [done, router]);

  // Teclado: espaço vira; 1 a 4 respondem.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === " " && current) {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) {
        rate(RATINGS[Number(e.key) - 1]);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, flipped, rate]);

  if (total === 0 || done) {
    const finished = done;
    return (
      <section
        aria-labelledby="fc-empty-title"
        className="flex flex-col items-center gap-4 rounded-[28px] border border-border bg-panel px-6 py-12 text-center"
      >
        <Mascot size={96} />
        <h2 id="fc-empty-title" className="text-xl font-semibold">
          {finished ? t.doneTitle : t.upToDateTitle}
        </h2>
        <p className="max-w-[46ch] text-sm text-muted">
          {finished ? t.doneText(reviewed) : t.upToDateText}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {!studyAll && (
            <Link
              href={`/flashcards?d=${deckId}&todos=1`}
              className="inline-flex min-h-11 items-center rounded-pill bg-text px-5 text-sm font-semibold text-bg"
            >
              {t.studyAll}
            </Link>
          )}
          <Link
            href={`/aula?tema=${encodeURIComponent(deckTitle)}`}
            className="inline-flex min-h-11 items-center rounded-pill border border-border px-5 text-sm hover:border-border-strong"
          >
            {t.learnLive}
          </Link>
        </div>
      </section>
    );
  }

  const position = Math.min(reviewed + 1, total);
  return (
    <section aria-label={deckTitle} className="flex flex-col items-center gap-[18px]">
      <div className="flex w-full max-w-[760px] items-center gap-3.5 text-[13px] text-muted">
        <span className="tabular-nums">{t.cardOf(position, total)}</span>
        <span
          role="progressbar"
          aria-label={t.sessionProgress}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={reviewed}
          className="h-1.5 flex-1 rounded-[3px] bg-border"
        >
          <span
            className="block h-1.5 rounded-[3px] bg-text transition-[width] motion-reduce:transition-none"
            style={{ width: `${Math.round((reviewed / total) * 100)}%` }}
          />
        </span>
      </div>

      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-label={flipped ? t.answer : t.showAnswer}
        className="flex min-h-[340px] w-full max-w-[760px] cursor-pointer flex-col items-center justify-center gap-[18px] rounded-[28px] border border-[#33333a] bg-[linear-gradient(160deg,#18181c,#0e0e10)] px-6 py-9 text-center md:px-10"
      >
        <span className="rounded-pill border border-[#3a3a41] px-3.5 py-1 text-xs text-[#c9c9cf]">
          {flipped ? t.answer : t.question}
        </span>
        {/* Mantém a pergunta visível no verso, menor, para dar contexto. */}
        {flipped ? (
          <>
            <span className="max-w-[44ch] text-sm text-muted">
              <RichText text={current.front} />
            </span>
            <span
              aria-live="polite"
              className="max-w-[44ch] text-[17px] leading-[1.55] text-[#e4e4e7] [&_.katex]:text-[1.15em]"
            >
              <RichText text={current.back} />
            </span>
          </>
        ) : (
          <>
            <span className="max-w-[24ch] text-[24px] leading-[1.35] font-medium md:text-[30px]">
              <RichText text={current.front} />
            </span>
            <span className="text-sm text-muted">{t.flipHint}</span>
          </>
        )}
      </button>

      <div
        role="group"
        aria-label={t.howWell}
        className="grid w-full max-w-[760px] grid-cols-2 gap-3 sm:grid-cols-4"
      >
        {RATINGS.map((r, i) => (
          <button
            key={r}
            type="button"
            disabled={!flipped || pending}
            onClick={() => rate(r)}
            aria-keyshortcuts={String(i + 1)}
            className={cn(
              "min-h-16 rounded-2xl border text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-40",
              RATING_STYLE[r],
            )}
          >
            {t.ratings[r]}
            <br />
            <span className="text-xs font-normal opacity-80">
              {preview ? intervalLabel(preview[r]) : ""}
            </span>
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <p className="hidden text-[13px] text-muted md:block">{t.flipKeyHint}</p>
    </section>
  );
}
