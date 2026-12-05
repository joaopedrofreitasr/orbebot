/** Funções puras da tela de Questões (testáveis). */

export const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

/** Flashcard a partir de uma questão errada. */
export function mistakeCard(q: {
  statement: string;
  options: string[];
  correct_index: number;
  explanation: string;
}): { front: string; back: string } {
  const right = q.options[q.correct_index] ?? "";
  return {
    front: q.statement.slice(0, 2000),
    back: `Resposta: ${right}\n\n${q.explanation}`.slice(0, 4000),
  };
}

/** "1 min 40 s", "35 s". */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const min = Math.floor(total / 60);
  const s = total % 60;
  if (min === 0) return `${s} s`;
  return s === 0 ? `${min} min` : `${min} min ${s} s`;
}

export type TopicMastery = { topic: string; percent: number; answered: number };

/** Acerto por tema (primeira resposta de cada questão), temas mais praticados primeiro. */
export function masteryByTopic(
  rows: { topic: string; isCorrect: boolean }[],
  max = 5,
): TopicMastery[] {
  const byTopic = new Map<string, { label: string; hits: number; total: number }>();
  for (const r of rows) {
    const key = r.topic.trim().toLowerCase();
    const cur = byTopic.get(key) ?? { label: r.topic.trim(), hits: 0, total: 0 };
    cur.total++;
    if (r.isCorrect) cur.hits++;
    byTopic.set(key, cur);
  }
  return [...byTopic.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, max)
    .map((t) => ({
      topic: t.label,
      percent: Math.round((t.hits / t.total) * 100),
      answered: t.total,
    }));
}
