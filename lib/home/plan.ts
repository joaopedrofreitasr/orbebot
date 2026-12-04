import { catalogTopic, CATALOG_TOPICS, type CatalogTopic } from "@/lib/catalog/topics";
import {
  DONE_MIN_ANSWERED,
  TIME_ZONE,
  topicSlugFor,
  type TrackTopic,
} from "@/lib/progress/compute";

/** Funções puras da tela Início (testáveis). */

export type Greeting = "morning" | "afternoon" | "evening";

export function greetingFor(now: Date): Greeting {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "numeric", hourCycle: "h23" })
      .format(now)
      .replace(/\D/g, ""),
  );
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}

/** "Quarta-feira, 2 de dezembro". */
export function longDate(now: Date): string {
  const s = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Primeiro nome (só para a saudação na tela). */
export function firstName(name: string | null): string {
  return (name ?? "").trim().split(/\s+/)[0]?.slice(0, 40) ?? "";
}

export type ContinueCard = {
  title: string;
  /** Tópico do catálogo, se o tema tiver aula pronta. */
  slug: string | null;
  state: "new" | "watch" | "practice" | "mastery";
  percent: number | null;
  missing: number;
  /** Primário: assistir à aula pronta ou entrar na aula ao vivo. */
  lessonHref: string;
  practiceHref: string;
};

/**
 * "Continuar de onde parou": o último tema estudado; sem histórico, o tópico
 * atual da trilha.
 */
export function continueCard(
  lastTopic: string | null,
  current: TrackTopic | null,
  stats: Map<string, { hits: number; total: number }>,
  watched: ReadonlySet<string>,
): ContinueCard | null {
  const slug = lastTopic ? topicSlugFor(lastTopic, CATALOG_TOPICS) : (current?.slug ?? null);
  const topic: CatalogTopic | undefined = slug ? catalogTopic(slug) : undefined;
  const title = topic?.title ?? lastTopic;
  if (!title) return null;
  const s = slug ? stats.get(slug) : undefined;
  const answered = s?.total ?? 0;
  const percent = s && s.total > 0 ? Math.round((s.hits / s.total) * 100) : null;
  const seen = slug ? watched.has(slug) : false;
  const state: ContinueCard["state"] = !lastTopic
    ? "new"
    : slug && !seen && answered === 0
      ? "watch"
      : answered < DONE_MIN_ANSWERED
        ? "practice"
        : "mastery";
  return {
    title,
    slug: slug ?? null,
    state,
    percent,
    missing: Math.max(0, DONE_MIN_ANSWERED - answered),
    lessonHref: slug ? `/aula?aula=${slug}` : `/aula?tema=${encodeURIComponent(title)}`,
    practiceHref: `/questoes?tema=${encodeURIComponent(title)}`,
  };
}

export type Suggestion =
  | { kind: "cards"; count: number; minutes: number; href: string }
  | { kind: "mistakes"; topic: string; count: number; href: string }
  | { kind: "summary"; topic: string; ready: boolean; href: string }
  | { kind: "lesson"; topic: string; href: string };

/** Sugestões do Orbe para hoje (até 3), sem IA. */
export function suggestions(input: {
  due: number;
  mostWrong: { topic: string; count: number } | null;
  focus: ContinueCard | null;
  summaryId: string | null;
}): Suggestion[] {
  const out: Suggestion[] = [];
  if (input.due > 0) {
    out.push({
      kind: "cards",
      count: input.due,
      // ~20 s por cartão.
      minutes: Math.max(1, Math.round((input.due * 20) / 60)),
      href: "/flashcards",
    });
  }
  if (input.mostWrong) {
    out.push({
      kind: "mistakes",
      topic: input.mostWrong.topic,
      count: input.mostWrong.count,
      href: `/questoes?tema=${encodeURIComponent(input.mostWrong.topic)}`,
    });
  }
  const focus = input.focus;
  if (focus) {
    if (focus.state === "new" || focus.state === "watch") {
      out.push({ kind: "lesson", topic: focus.title, href: focus.lessonHref });
    }
    out.push({
      kind: "summary",
      topic: focus.title,
      ready: input.summaryId !== null,
      href: input.summaryId
        ? `/materiais?m=${input.summaryId}`
        : `/materiais?tema=${encodeURIComponent(focus.title)}`,
    });
  }
  return out.slice(0, 3);
}

/** Até 5 tópicos da trilha em volta do atual (para o resumo do Início), com a posição. */
export function trackWindow(track: TrackTopic[], size = 5): (TrackTopic & { n: number })[] {
  const i = Math.max(
    0,
    track.findIndex((x) => x.status === "current"),
  );
  const start = Math.max(0, Math.min(i - 3, track.length - size));
  return track.slice(start, start + size).map((x, k) => ({ ...x, n: start + k + 1 }));
}
