import { normalizeTitle, type CatalogTopic } from "@/lib/catalog/topics";

/**
 * Cálculos da tela de Progresso (funções puras, testáveis).
 * Tudo sai de `attempts`, `reviews`, `study_sessions` e dos baralhos das aulas.
 */

export const TIME_ZONE = "America/Sao_Paulo";
/** Domínio mínimo e questões respondidas para um tópico contar como concluído. */
export const DONE_PERCENT = 70;
export const DONE_MIN_ANSWERED = 4;

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "2026-12-04" no fuso do Brasil. */
export function dayKey(date: Date): string {
  return dayFormat.format(date);
}

/** Dia anterior/seguinte de uma chave "AAAA-MM-DD". */
export function shiftDay(key: string, delta: number): string {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** 0 = domingo. */
export function weekdayOf(key: string): number {
  return new Date(`${key}T12:00:00Z`).getUTCDay();
}

export type DayTime = { key: string; weekday: number; seconds: number; today: boolean };

/** Tempo de estudo dos últimos 7 dias (o último é hoje). */
export function weekTime(sessions: { startedAt: Date; seconds: number }[], now: Date): DayTime[] {
  const today = dayKey(now);
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6));
  const total = new Map(days.map((d) => [d, 0]));
  for (const s of sessions) {
    const k = dayKey(s.startedAt);
    if (total.has(k)) total.set(k, (total.get(k) ?? 0) + Math.max(0, s.seconds));
  }
  return days.map((key) => ({
    key,
    weekday: weekdayOf(key),
    seconds: total.get(key) ?? 0,
    today: key === today,
  }));
}

/** Dias seguidos com estudo, terminando hoje (ou ontem, se hoje ainda não estudou). */
export function studyStreak(activity: Date[], now: Date): number {
  const days = new Set(activity.map(dayKey));
  let cursor = dayKey(now);
  if (!days.has(cursor)) cursor = shiftDay(cursor, -1);
  let n = 0;
  while (days.has(cursor)) {
    n++;
    cursor = shiftDay(cursor, -1);
  }
  return n;
}

/** Maior sequência de acertos (respostas em ordem de tempo). */
export function bestCorrectRun(results: boolean[]): number {
  let best = 0;
  let run = 0;
  for (const ok of results) {
    run = ok ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/**
 * Tópico do catálogo de um tema livre ("Equação do 2º grau (Bhaskara)").
 * Vale o título igual; senão, o título mais longo contido no tema.
 */
export function topicSlugFor(
  topic: string,
  topics: readonly Pick<CatalogTopic, "slug" | "title">[],
): string | null {
  const wanted = normalizeTitle(topic);
  let best: { slug: string; len: number } | null = null;
  for (const t of topics) {
    const title = normalizeTitle(t.title);
    if (title === wanted) return t.slug;
    if (title.length >= 6 && ` ${wanted} `.includes(` ${title} `)) {
      if (!best || title.length > best.len) best = { slug: t.slug, len: title.length };
    }
  }
  return best?.slug ?? null;
}

export type TopicStatus = "done" | "current" | "todo";

export type TrackTopic = {
  slug: string;
  title: string;
  status: TopicStatus;
  /** Domínio (%) pelas questões; null sem respostas. */
  percent: number | null;
  answered: number;
  watched: boolean;
};

export type TopicStats = Map<string, { hits: number; total: number }>;

/** Acerto por tópico do catálogo (primeira resposta de cada questão). */
export function statsByTopic(
  answers: { topic: string; isCorrect: boolean }[],
  topics: readonly Pick<CatalogTopic, "slug" | "title">[],
): TopicStats {
  const stats: TopicStats = new Map();
  for (const a of answers) {
    const slug = topicSlugFor(a.topic, topics);
    if (!slug) continue;
    const cur = stats.get(slug) ?? { hits: 0, total: 0 };
    cur.total++;
    if (a.isCorrect) cur.hits++;
    stats.set(slug, cur);
  }
  return stats;
}

export function isDone(s: { hits: number; total: number } | undefined): boolean {
  return (
    !!s && s.total >= DONE_MIN_ANSWERED && Math.round((s.hits / s.total) * 100) >= DONE_PERCENT
  );
}

/** Situação de cada tópico de uma trilha (na ordem do catálogo). */
export function trackProgress(
  topics: readonly Pick<CatalogTopic, "slug" | "title">[],
  stats: TopicStats,
  watched: ReadonlySet<string>,
): TrackTopic[] {
  const rows = topics.map((t) => {
    const s = stats.get(t.slug);
    return {
      slug: t.slug,
      title: t.title,
      done: isDone(s),
      percent: s && s.total > 0 ? Math.round((s.hits / s.total) * 100) : null,
      answered: s?.total ?? 0,
      watched: watched.has(t.slug),
    };
  });
  // O tópico atual é o primeiro não concluído já começado; senão, o primeiro não concluído.
  const started = rows.find((r) => !r.done && (r.answered > 0 || r.watched));
  const current = started ?? rows.find((r) => !r.done);
  return rows.map(({ done, ...r }) => ({
    ...r,
    status: done ? "done" : r.slug === current?.slug ? "current" : "todo",
  }));
}

/** Trilha padrão: a com mais respostas; sem atividade, a primeira da série. */
export function defaultTrack(
  topics: readonly { slug: string; track: string; grade: number }[],
  stats: TopicStats,
  grade: number | null,
): string {
  const count = new Map<string, number>();
  for (const t of topics) {
    const n = stats.get(t.slug)?.total ?? 0;
    if (n > 0) count.set(t.track, (count.get(t.track) ?? 0) + n);
  }
  const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
  if (top) return top[0];
  return (topics.find((t) => t.grade === grade) ?? topics[0])?.track ?? "algebra";
}

/** Sugestão do Orbe (sem IA): o que falta no tópico atual e o que revisar. */
export type Hint =
  | { kind: "start"; topic: TrackTopic }
  | { kind: "continue"; topic: TrackTopic; missing: number; review: TrackTopic | null }
  | { kind: "review"; topic: TrackTopic; review: TrackTopic }
  | { kind: "complete" };

export function orbeHint(track: TrackTopic[]): Hint {
  const current = track.find((t) => t.status === "current");
  if (!current) return { kind: "complete" };
  const review =
    track
      .filter((t) => t.slug !== current.slug && t.percent !== null && t.percent < 60)
      .sort((a, b) => (a.percent ?? 0) - (b.percent ?? 0))[0] ?? null;
  if (current.answered === 0 && !current.watched) {
    return review ? { kind: "review", topic: current, review } : { kind: "start", topic: current };
  }
  const missing = Math.max(0, DONE_MIN_ANSWERED - current.answered);
  return { kind: "continue", topic: current, missing, review };
}

export type Achievement = {
  id: string;
  family: "streak" | "answered" | "run" | "cards" | "topics";
  goal: number;
  value: number;
  earned: boolean;
};

const GOALS: Record<Achievement["family"], number[]> = {
  streak: [3, 7, 15, 30],
  answered: [10, 50, 100, 250],
  run: [5, 10, 20],
  cards: [50, 200, 500],
  topics: [1, 5, 10],
};

/** Conquistas: a maior de cada família já ganha e a próxima mais perto. */
export function achievements(values: Record<Achievement["family"], number>): {
  earned: Achievement[];
  next: Achievement | null;
} {
  const earned: Achievement[] = [];
  const pending: Achievement[] = [];
  for (const family of Object.keys(GOALS) as Achievement["family"][]) {
    const value = values[family];
    const goals = GOALS[family];
    const top = goals.filter((g) => value >= g).at(-1);
    if (top !== undefined)
      earned.push({ id: `${family}-${top}`, family, goal: top, value, earned: true });
    const nextGoal = goals.find((g) => value < g);
    if (nextGoal !== undefined)
      pending.push({ id: `${family}-${nextGoal}`, family, goal: nextGoal, value, earned: false });
  }
  const next = pending.sort((a, b) => b.value / b.goal - a.value / a.goal)[0] ?? null;
  return { earned, next };
}

/** "6 h 40 min", "45 min" (curto: "1 h 10"). */
export function formatStudyTime(seconds: number, short = false): string {
  const total = Math.round(Math.max(0, seconds) / 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return short ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h ${m} min`;
}
