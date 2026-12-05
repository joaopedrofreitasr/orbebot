import { ArrowRight, BookOpen, CircleCheck, Layers, Play } from "lucide-react";
import Link from "next/link";
import { Mascot } from "@/components/ui/mascot";
import type { ContinueCard, Suggestion } from "@/lib/home/plan";
import { messages } from "@/lib/i18n/pt-BR";

const t = messages.home;

/** "Continuar de onde parou" (Main.dc.html). */
export function ContinueSection({
  focus,
  fromHistory,
}: {
  focus: ContinueCard | null;
  fromHistory: boolean;
}) {
  const text = !focus
    ? t.emptyText
    : focus.state === "practice"
      ? t.continueText.practice(focus.missing)
      : focus.state === "mastery"
        ? t.continueText.mastery(focus.percent ?? 0)
        : t.continueText[focus.state];
  return (
    <section
      aria-labelledby="continuar-titulo"
      className="flex items-center justify-between gap-5 rounded-card-lg border border-[#2a2a30] bg-[linear-gradient(135deg,#19191d_0%,#0f0f11_70%)] px-6 py-6 sm:px-7"
    >
      <div className="flex min-w-0 flex-col gap-3">
        <p className="text-[13px] text-muted">{fromHistory ? t.continueTitle : t.startTitle}</p>
        <h2 id="continuar-titulo" className="text-2xl font-semibold tracking-[-0.01em]">
          {focus?.title ?? t.emptyTitle}
        </h2>
        <p className="text-sm leading-relaxed text-text-soft">{text}</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {focus ? (
            <>
              <Link
                href={focus.lessonHref}
                className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-primary-bg px-5 text-sm font-semibold text-primary-fg"
              >
                <Play className="size-4 fill-current" aria-hidden="true" />
                {focus.slug ? t.watchLesson : t.liveLesson}
              </Link>
              <Link
                href={focus.practiceHref}
                className="inline-flex min-h-11 items-center rounded-pill border border-border-strong bg-panel px-5 text-sm font-semibold text-text"
              >
                {t.practice}
              </Link>
            </>
          ) : (
            <Link
              href="/aula"
              className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-primary-bg px-5 text-sm font-semibold text-primary-fg"
            >
              <Play className="size-4 fill-current" aria-hidden="true" />
              {messages.nav.lesson}
            </Link>
          )}
        </div>
      </div>
      <Mascot size={120} alt="" className="hidden shrink-0 sm:block" />
    </section>
  );
}

const SUGGESTION_ICONS = {
  cards: Layers,
  mistakes: CircleCheck,
  summary: BookOpen,
  lesson: Play,
};

function suggestionText(s: Suggestion) {
  switch (s.kind) {
    case "cards":
      return t.suggestion.cards(s.count, s.minutes);
    case "mistakes":
      return t.suggestion.mistakes(s.topic, s.count);
    case "summary":
      return t.suggestion.summary(s.topic, s.ready);
    case "lesson":
      return t.suggestion.lesson(s.topic);
  }
}

/** "O Orbe sugere para hoje". */
export function SuggestionsSection({ items }: { items: Suggestion[] }) {
  return (
    <section
      aria-labelledby="sugestoes-titulo"
      className="flex flex-col gap-3 rounded-card border border-border bg-panel px-6 py-5"
    >
      <h2 id="sugestoes-titulo" className="text-base font-semibold">
        {t.suggestionsTitle}
      </h2>
      {items.length === 0 && <p className="text-sm text-muted">{t.suggestionsEmpty}</p>}
      <ul className="flex flex-col gap-1">
        {items.map((s) => {
          const Icon = SUGGESTION_ICONS[s.kind];
          const text = suggestionText(s);
          return (
            <li key={s.kind}>
              <Link
                href={s.href}
                className="-mx-2 flex items-center gap-3 rounded-field px-2 py-2 transition-[background-color] hover:bg-panel-2"
              >
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#222227]"
                >
                  <Icon className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block font-semibold">{text.title}</span>
                  <span className="block text-[13px] text-muted">{text.hint}</span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
