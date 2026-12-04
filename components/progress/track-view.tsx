import { Check } from "lucide-react";
import Link from "next/link";
import { Mascot } from "@/components/ui/mascot";
import { messages } from "@/lib/i18n/pt-BR";
import type { Hint, TrackTopic } from "@/lib/progress/compute";
import { cn } from "@/lib/utils";

const t = messages.progress;

function hintText(hint: Hint): string {
  switch (hint.kind) {
    case "complete":
      return t.hintComplete;
    case "start":
      return t.hintStart(hint.topic.title);
    case "review":
      return (
        t.hintStart(hint.topic.title) + t.hintReview(hint.review.title, hint.review.percent ?? 0)
      );
    case "continue":
      return (
        t.hintContinue(hint.topic.title, hint.missing, hint.topic.percent) +
        (hint.review ? t.hintReview(hint.review.title, hint.review.percent ?? 0) : "")
      );
  }
}

/** Para onde o "Continuar" leva: a aula pronta (se ainda não viu) ou as questões. */
function continueHref(topic: TrackTopic): string {
  return topic.watched
    ? `/questoes?tema=${encodeURIComponent(topic.title)}`
    : `/aula?aula=${topic.slug}`;
}

/** Trilha (Progresso.dc.html): escolha da trilha, tópicos em linha e dica do Orbe. */
export function TrackView({
  tracks,
  trackSlug,
  trackName,
  topics,
  hint,
}: {
  tracks: readonly { slug: string; title: string }[];
  trackSlug: string;
  trackName: string;
  topics: TrackTopic[];
  hint: Hint;
}) {
  const done = topics.filter((x) => x.status === "done").length;
  const current = hint.kind === "complete" ? null : hint.topic;

  return (
    <section
      aria-labelledby="trilha-titulo"
      className="flex flex-col gap-5 rounded-card-lg border border-border bg-panel px-5 py-6 sm:px-7"
    >
      <nav aria-label={t.tracksLabel} className="-mx-1 overflow-x-auto px-1 pb-1">
        <ul className="flex w-max gap-2">
          {tracks.map((x) => {
            const selected = x.slug === trackSlug;
            return (
              <li key={x.slug}>
                <Link
                  href={`/progresso?trilha=${x.slug}`}
                  aria-current={selected ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-pill border px-4 text-[13px] whitespace-nowrap transition-[border-color,color]",
                    selected
                      ? "border-primary-bg bg-primary-bg font-semibold text-primary-fg"
                      : "border-border bg-panel text-text-soft hover:border-border-strong hover:text-text",
                  )}
                >
                  {x.title}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="trilha-titulo" className="text-lg font-semibold">
          {t.trackTitle(trackName)}
        </h2>
        <span className="text-[13px] text-muted tabular-nums">
          {t.trackCount(done, topics.length)}
        </span>
      </div>

      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <ol
          className="relative grid min-w-full gap-2 text-center text-[13px]"
          style={{
            gridTemplateColumns: `repeat(${topics.length}, minmax(0, 1fr))`,
            minWidth: `${topics.length * 100}px`,
          }}
        >
          {/* Linha que liga os tópicos */}
          <span
            aria-hidden="true"
            className="absolute top-[23px] h-[3px] bg-border"
            style={{ left: `${50 / topics.length}%`, right: `${50 / topics.length}%` }}
          />
          {done > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-[23px] h-[3px] bg-text"
              style={{
                left: `${50 / topics.length}%`,
                width: `${(Math.min(done, topics.length - 1) / topics.length) * 100}%`,
              }}
            />
          )}
          {topics.map((topic, i) => (
            <li
              key={topic.slug}
              className={cn(
                "relative flex flex-col items-center gap-2.5",
                topic.status === "todo" && "text-muted",
                topic.status === "current" && "font-semibold",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-12 place-items-center rounded-full font-bold",
                  topic.status === "done" && "bg-text text-bg",
                  topic.status === "current" &&
                    "border-[3px] border-text bg-bg shadow-[0_0_0_6px_#ffffff14]",
                  topic.status === "todo" && "border-2 border-dashed border-border-strong bg-bg",
                )}
              >
                {topic.status === "done" ? <Check className="size-5" strokeWidth={3} /> : i + 1}
              </span>
              <span className="max-w-[120px] leading-snug">{topic.title}</span>
              <span className="text-xs font-normal text-muted tabular-nums">
                <span className="sr-only">
                  {topic.status === "done"
                    ? t.statusDone
                    : topic.status === "current"
                      ? t.statusCurrent
                      : t.statusTodo}
                  {", "}
                </span>
                {topic.percent === null ? t.noAnswers : t.mastery(topic.percent)}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex flex-col gap-3 rounded-field border border-border bg-panel-2 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex flex-1 items-center gap-3.5">
          <Mascot size={40} alt="" className="shrink-0" />
          <p className="text-sm leading-normal text-text-soft">
            <span className="font-semibold text-text">{t.orbe}</span> {hintText(hint)}
          </p>
        </div>
        {current && (
          <div className="flex gap-2">
            <Link
              href={continueHref(current)}
              className="inline-flex min-h-11 items-center rounded-pill bg-primary-bg px-5 text-sm font-semibold text-primary-fg"
            >
              {t.continue}
            </Link>
            {(hint.kind === "continue" || hint.kind === "review") && hint.review && (
              <Link
                href={`/questoes?tema=${encodeURIComponent(hint.review.title)}`}
                className="inline-flex min-h-11 items-center rounded-pill border border-border-strong bg-panel px-5 text-sm font-semibold text-text"
              >
                {t.practice}
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
