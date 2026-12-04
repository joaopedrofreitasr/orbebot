import { Check } from "lucide-react";
import Link from "next/link";
import { messages } from "@/lib/i18n/pt-BR";
import type { TrackTopic } from "@/lib/progress/compute";
import { cn } from "@/lib/utils";

const t = messages.progress;

/** Trilha resumida do Início (até 5 tópicos) com link para o Progresso. */
export function TrackMini({
  trackSlug,
  trackName,
  topics,
}: {
  trackSlug: string;
  trackName: string;
  topics: (TrackTopic & { n: number })[];
}) {
  return (
    <section
      aria-labelledby="trilha-mini-titulo"
      className="flex flex-col gap-[18px] rounded-card border border-border bg-panel px-6 py-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="trilha-mini-titulo" className="text-base font-semibold">
          {t.trackTitle(trackName)}
        </h2>
        <Link
          href={`/progresso?trilha=${trackSlug}`}
          className="rounded-field text-[13px] text-muted underline-offset-4 hover:text-text hover:underline"
        >
          {messages.home.trackLink}
        </Link>
      </div>
      <ol
        className="grid gap-1.5 text-center text-[11px] sm:gap-2.5 sm:text-[13px]"
        style={{ gridTemplateColumns: `repeat(${topics.length}, minmax(0, 1fr))` }}
      >
        {topics.map((topic) => (
          <li
            key={topic.slug}
            className={cn(
              "flex flex-col items-center gap-2",
              topic.status === "todo" && "text-muted",
              topic.status === "current" && "font-semibold",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "grid size-10 place-items-center rounded-full text-sm font-bold",
                topic.status === "done" && "bg-text text-bg",
                topic.status === "current" && "border-[3px] border-text bg-bg",
                topic.status === "todo" && "border-2 border-dashed border-border-strong bg-bg",
              )}
            >
              {topic.status === "done" ? <Check className="size-4" strokeWidth={3} /> : topic.n}
            </span>
            <span className="line-clamp-2 leading-snug [overflow-wrap:anywhere]">
              {topic.title}
            </span>
            <span className="sr-only">
              {topic.status === "done"
                ? t.statusDone
                : topic.status === "current"
                  ? t.statusCurrent
                  : t.statusTodo}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
