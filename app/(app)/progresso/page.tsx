import type { Metadata } from "next";
import { Suspense } from "react";
import { Achievements } from "@/components/progress/achievements";
import { TrackView } from "@/components/progress/track-view";
import { WeekChart } from "@/components/progress/week-chart";
import { requireStudent } from "@/lib/auth/session";
import { messages } from "@/lib/i18n/pt-BR";
import { loadProgress } from "@/lib/progress/server";

const t = messages.progress;

export const metadata: Metadata = { title: `${messages.nav.progress} · Orbe` };

/** Progresso. `?trilha=<slug>` escolhe a trilha mostrada. */
export default function ProgressPage({ searchParams }: PageProps<"/progresso">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <ProgressLoader searchParams={searchParams} />
    </Suspense>
  );
}

async function ProgressLoader({
  searchParams,
}: {
  searchParams: PageProps<"/progresso">["searchParams"];
}) {
  const { trilha } = await searchParams;
  const student = await requireStudent();
  const p = await loadProgress({
    grade: student.grade,
    track: typeof trilha === "string" ? trilha : undefined,
  });
  const { streak, totals } = p;

  const numbers = [
    { value: String(streak), label: t.stats.streak },
    { value: String(totals.answered), label: t.stats.answered },
    {
      value: totals.answered ? `${Math.round((totals.hits / totals.answered) * 100)}%` : "—",
      label: t.stats.accuracy,
    },
    { value: String(totals.cardsReviewed), label: t.stats.cards },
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
        tracks={p.tracks}
        trackSlug={p.trackInfo.slug}
        trackName={p.trackInfo.title}
        topics={p.track}
        hint={p.hint}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <WeekChart days={p.week} />
        <Achievements earned={p.badges.earned} next={p.badges.next} />
      </div>
    </div>
  );
}
