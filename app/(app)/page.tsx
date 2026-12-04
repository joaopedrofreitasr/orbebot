import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Achievements } from "@/components/progress/achievements";
import { TrackMini } from "@/components/progress/track-mini";
import { ContinueSection, SuggestionsSection } from "@/components/home/sections";
import { requireStudent } from "@/lib/auth/session";
import {
  continueCard,
  firstName,
  greetingFor,
  longDate,
  suggestions,
  trackWindow,
} from "@/lib/home/plan";
import { messages } from "@/lib/i18n/pt-BR";
import { formatStudyTime } from "@/lib/progress/compute";
import { loadProgress } from "@/lib/progress/server";

const t = messages.home;

export const metadata: Metadata = { title: `${messages.nav.home} · Orbe` };

/** Início: saudação, pergunta rápida, continuar, sugestões, números e trilha. */
export default function Home() {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <HomeLoader />
    </Suspense>
  );
}

async function HomeLoader() {
  const student = await requireStudent();
  const p = await loadProgress({ grade: student.grade });
  const now = new Date();

  const current = p.track.find((x) => x.status === "current") ?? null;
  const focus = continueCard(p.lastTopic, current, p.stats, p.watched);
  const summary = focus ? p.summaryFor(focus.title) : null;
  const todo = suggestions({
    due: p.due,
    mostWrong: p.mostWrong,
    focus,
    summaryId: summary?.id ?? null,
  });
  const weekSeconds = p.week.reduce((a, d) => a + d.seconds, 0);
  const reviewAccuracy = p.weekTotals.reviews
    ? Math.round((p.weekTotals.reviewsRight / p.weekTotals.reviews) * 100)
    : null;

  const stats = [
    { label: t.stats.streak, value: t.stats.streakValue(p.streak), hint: null },
    { label: t.stats.cards, value: String(p.due), hint: t.stats.cardsHint(reviewAccuracy) },
    {
      label: t.stats.questions,
      value: String(p.weekTotals.answered),
      hint: t.stats.questionsHint,
    },
    { label: t.stats.time, value: formatStudyTime(weekSeconds), hint: t.stats.timeHint },
  ];

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.01em]">
            {t.hello(t.greeting[greetingFor(now)], firstName(student.displayName))}
          </h1>
          <p className="mt-1 text-sm text-muted">{longDate(now)}</p>
        </div>
        <form action="/chat" className="flex w-full max-w-[420px] items-center gap-2">
          <label htmlFor="pergunta-rapida" className="sr-only">
            {t.askLabel}
          </label>
          <div className="relative flex-1">
            <MessageCircle
              className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              id="pergunta-rapida"
              name="q"
              required
              maxLength={2000}
              autoComplete="off"
              placeholder={t.askPlaceholder}
              className="min-h-11 w-full rounded-pill border border-border bg-panel pr-4 pl-10 text-sm text-text placeholder:text-muted focus-visible:border-border-strong"
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-11 shrink-0 items-center rounded-pill bg-primary-bg px-5 text-sm font-semibold text-primary-fg"
          >
            {t.askSend}
          </button>
        </form>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ContinueSection focus={focus} fromHistory={p.lastTopic !== null} />
        <SuggestionsSection items={todo} />
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
        {stats.map((s) => (
          <div
            key={s.label}
            className="flex flex-col rounded-[20px] border border-border bg-panel px-5 py-4"
          >
            <dt className="text-[13px] text-muted">{s.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{s.value}</dd>
            {s.hint && <dd className="text-xs text-muted">{s.hint}</dd>}
          </div>
        ))}
      </dl>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <TrackMini
          trackSlug={p.trackInfo.slug}
          trackName={p.trackInfo.title}
          topics={trackWindow(p.track)}
        />
        <Achievements earned={p.badges.earned.slice(0, 2)} next={p.badges.next} />
      </div>
    </div>
  );
}
